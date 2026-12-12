// ============================================================
// src/services/WalletService.ts
// ============================================================

import sql from 'mssql';
import { v4 as uuidv4 } from 'uuid';
import { Network, WalletRecord } from '../types/index';
import { TABLES, SUPPORTED_NETWORKS, toNumericVaultId, parseNumericVaultIndex } from '../utils/constants';
import { logger } from '../utils/logger';
import { getPool, transaction } from '../db/connection';
import {
  deriveUserDepositAddress,
  deriveOmnibusAddress,
  deriveRevenueAddress,
  deriveGasStationAddress,
} from '../kms/Deriver';
import { akvClient } from '../kms/AwsSecretsClient';

export class WalletService {
  private readonly usersTable: string = TABLES.USERS;
  private readonly walletsTable: string = TABLES.WALLETS;
  private readonly configTable: string = TABLES.CONFIG;

  /**
   * Resolves a user record by external_user_id or by numeric Fireblocks-compatible vaultId (e.g. "10007" -> derivation_index 7).
   */
  public async resolveUserRecord(
    idOrExternalUserId: string
  ): Promise<{ id: string; externalUserId: string; derivationIndex: number } | null> {
    const pool = await getPool();
    const byExternal = await pool
      .request()
      .input('externalUserId', sql.NVarChar(100), idOrExternalUserId)
      .query(`
        SELECT id, external_user_id AS externalUserId, derivation_index AS derivationIndex
        FROM ${this.usersTable}
        WHERE external_user_id = @externalUserId
      `);

    if (byExternal.recordset.length > 0 && byExternal.recordset[0]) {
      const row = byExternal.recordset[0];
      return {
        id: String(row.id),
        externalUserId: String(row.externalUserId),
        derivationIndex: Number(row.derivationIndex),
      };
    }

    const parsedIndex = parseNumericVaultIndex(idOrExternalUserId);
    if (parsedIndex !== null) {
      const byIndex = await pool
        .request()
        .input('derivationIndex', sql.Int, parsedIndex)
        .query(`
          SELECT id, external_user_id AS externalUserId, derivation_index AS derivationIndex
          FROM ${this.usersTable}
          WHERE derivation_index = @derivationIndex
        `);

      if (byIndex.recordset.length > 0 && byIndex.recordset[0]) {
        const row = byIndex.recordset[0];
        return {
          id: String(row.id),
          externalUserId: String(row.externalUserId),
          derivationIndex: Number(row.derivationIndex),
        };
      }
    }

    return null;
  }

  /**
   * Resolves either a numeric vaultId ("10007") or string externalUserId ("_AFC24423")
   * into the canonical stored external_user_id.
   */
  public async resolveExternalUserId(idOrExternalUserId: string): Promise<string> {
    const user = await this.resolveUserRecord(idOrExternalUserId);
    return user ? user.externalUserId : idOrExternalUserId;
  }

  /**
   * Internal helper: Get existing user DB record or atomically create one with a reserved derivation_index.
   * Accepts either an external_user_id or a numeric vaultId matching an existing user's derivation_index.
   */
  private async getOrCreateUser(
    externalUserId: string
  ): Promise<{ id: string; externalUserId: string; derivationIndex: number }> {
    const existing = await this.resolveUserRecord(externalUserId);
    if (existing) {
      return existing;
    }

    const parsedIndex = parseNumericVaultIndex(externalUserId);

    // Atomic insert with derivation index reservation
    return await transaction(async (tx) => {
      const lockResult = await tx
        .request()
        .input('externalUserId', sql.NVarChar(100), externalUserId)
        .query(`
          SELECT id, external_user_id AS externalUserId, derivation_index AS derivationIndex
          FROM ${this.usersTable} WITH (UPDLOCK, HOLDLOCK)
          WHERE external_user_id = @externalUserId
        `);

      if (lockResult.recordset.length > 0 && lockResult.recordset[0]) {
        return {
          id: String(lockResult.recordset[0].id),
          externalUserId: String(lockResult.recordset[0].externalUserId ?? externalUserId),
          derivationIndex: Number(lockResult.recordset[0].derivationIndex),
        };
      }

      if (parsedIndex !== null) {
        const indexLock = await tx
          .request()
          .input('derivationIndex', sql.Int, parsedIndex)
          .query(`
            SELECT id, external_user_id AS externalUserId, derivation_index AS derivationIndex
            FROM ${this.usersTable} WITH (UPDLOCK, HOLDLOCK)
            WHERE derivation_index = @derivationIndex
          `);
        if (indexLock.recordset.length > 0 && indexLock.recordset[0]) {
          return {
            id: String(indexLock.recordset[0].id),
            externalUserId: String(indexLock.recordset[0].externalUserId),
            derivationIndex: Number(indexLock.recordset[0].derivationIndex),
          };
        }
      }

      const id = uuidv4();
      const insertResult = await tx
        .request()
        .input('id', sql.UniqueIdentifier, id)
        .input('externalUserId', sql.NVarChar(100), externalUserId)
        .query(`
          INSERT INTO ${this.usersTable} (id, external_user_id, derivation_index, created_at, updated_at)
          OUTPUT INSERTED.id, INSERTED.external_user_id AS externalUserId, INSERTED.derivation_index AS derivationIndex
          SELECT 
            @id,
            @externalUserId,
            ISNULL(MAX(derivation_index), -1) + 1,
            SYSDATETIMEOFFSET(),
            SYSDATETIMEOFFSET()
          FROM ${this.usersTable} WITH (TABLOCKX);
        `);

      const insertedRow = insertResult.recordset[0];
      return {
        id: String(insertedRow?.id ?? id),
        externalUserId: String(insertedRow?.externalUserId ?? externalUserId),
        derivationIndex: Number(insertedRow?.derivationIndex ?? 0),
      };
    });
  }

  /**
   * Derives deposit wallet addresses for a user across all specified or supported networks.
   */
  public async createUserWallets(externalUserId: string, networks?: Network[]): Promise<WalletRecord[]> {
    if (!externalUserId || externalUserId.trim().length === 0) {
      throw new Error('[WalletService] externalUserId is required.');
    }

    const { id: userId, externalUserId: resolvedExternalUserId, derivationIndex } = await this.getOrCreateUser(externalUserId);
    const vaultId = derivationIndex >= 0 ? toNumericVaultId(derivationIndex) : undefined;
    const targetNetworks = networks && networks.length > 0
      ? networks
      : SUPPORTED_NETWORKS;
    const createdWallets: WalletRecord[] = [];

    const pool = await getPool();
    const masterSeed = await akvClient.getMasterSeed();

    try {
      for (const network of targetNetworks) {
        // Check if wallet record already exists for user and network
        const existingWalletResult = await pool
          .request()
          .input('userId', sql.UniqueIdentifier, userId)
          .input('network', sql.NVarChar(20), network)
          .query(`
            SELECT 
              id,
              user_id AS userId,
              network,
              address,
              derivation_path AS derivationPath,
              created_at AS createdAt
            FROM ${this.walletsTable}
            WHERE user_id = @userId AND network = @network
          `);

        if (existingWalletResult.recordset.length > 0 && existingWalletResult.recordset[0]) {
          const row = existingWalletResult.recordset[0];
          createdWallets.push({
            id: String(row.id),
            userId: String(row.userId),
            externalUserId: resolvedExternalUserId,
            vaultId,
            network: row.network as Network,
            address: String(row.address),
            derivationPath: String(row.derivationPath),
            createdAt: new Date(String(row.createdAt)),
          });
          continue;
        }

        // Derive address and derivation path via KMS Deriver
        const derived = await deriveUserDepositAddress(masterSeed, network, derivationIndex);
        const walletId = uuidv4();

        await pool
          .request()
          .input('id', sql.UniqueIdentifier, walletId)
          .input('userId', sql.UniqueIdentifier, userId)
          .input('network', sql.NVarChar(20), network)
          .input('asset', sql.NVarChar(30), network)
          .input('address', sql.NVarChar(500), derived.address)
          .input('derivationPath', sql.NVarChar(200), derived.derivationPath)
          .query(`
            INSERT INTO ${this.walletsTable} 
              (id, user_id, network, asset, address, derivation_path, is_active, created_at)
            VALUES 
              (@id, @userId, @network, @asset, @address, @derivationPath, 1, SYSDATETIMEOFFSET());
          `);

        createdWallets.push({
          id: walletId,
          userId,
          externalUserId: resolvedExternalUserId,
          vaultId,
          network,
          address: derived.address,
          derivationPath: derived.derivationPath,
          createdAt: new Date(),
        });
      }
    } finally {
      masterSeed.fill(0);
    }

    return createdWallets;
  }

  /**
   * Get all active wallet addresses for an external user.
   */
  public async getUserWallets(externalUserId: string): Promise<WalletRecord[]> {
    const resolvedId = await this.resolveExternalUserId(externalUserId);
    const pool = await getPool();

    const result = await pool
      .request()
      .input('externalUserId', sql.NVarChar(100), resolvedId)
      .query(`
        SELECT 
          w.id,
          w.user_id AS userId,
          u.external_user_id AS externalUserId,
          u.derivation_index AS derivationIndex,
          w.network,
          w.asset,
          w.address,
          w.derivation_path AS derivationPath,
          w.created_at AS createdAt
        FROM ${this.walletsTable} w
        INNER JOIN ${this.usersTable} u ON w.user_id = u.id
        WHERE u.external_user_id = @externalUserId AND w.is_active = 1
        ORDER BY w.network ASC;
      `);

    return result.recordset.map((row: Record<string, unknown>) => {
      const idx = row.derivationIndex !== undefined && row.derivationIndex !== null ? Number(row.derivationIndex) : -1;
      return {
        id: String(row.id),
        userId: String(row.userId),
        externalUserId: String(row.externalUserId),
        vaultId: idx >= 0 ? toNumericVaultId(idx) : undefined,
        network: row.network as Network,
        address: String(row.address),
        derivationPath: String(row.derivationPath),
        createdAt: new Date(String(row.createdAt)),
      };
    });
  }

  /**
   * Get specific wallet for an external user and network.
   */
  public async getUserWalletForNetwork(externalUserId: string, network: Network): Promise<WalletRecord | null> {
    const resolvedId = await this.resolveExternalUserId(externalUserId);
    const pool = await getPool();

    const result = await pool
      .request()
      .input('externalUserId', sql.NVarChar(100), resolvedId)
      .input('network', sql.NVarChar(20), network)
      .query(`
        SELECT 
          w.id,
          w.user_id AS userId,
          u.external_user_id AS externalUserId,
          u.derivation_index AS derivationIndex,
          w.network,
          w.asset,
          w.address,
          w.derivation_path AS derivationPath,
          w.created_at AS createdAt
        FROM ${this.walletsTable} w
        INNER JOIN ${this.usersTable} u ON w.user_id = u.id
        WHERE u.external_user_id = @externalUserId 
          AND w.network = @network 
          AND w.is_active = 1;
      `);

    if (result.recordset.length === 0 || !result.recordset[0]) {
      return null;
    }

    const row = result.recordset[0];
    const idx = row.derivationIndex !== undefined && row.derivationIndex !== null ? Number(row.derivationIndex) : -1;
    return {
      id: String(row.id),
      userId: String(row.userId),
      externalUserId: String(row.externalUserId),
      vaultId: idx >= 0 ? toNumericVaultId(idx) : undefined,
      network: row.network as Network,
      address: String(row.address),
      derivationPath: String(row.derivationPath),
      createdAt: new Date(String(row.createdAt)),
    };
  }

  /**
   * Get omnibus vault address for a network.
   */
  public async getOmnibusAddress(network: Network): Promise<string> {
    const key = `${network.toLowerCase()}_omnibus_address`;
    const pool = await getPool();

    try {
      const result = await pool
        .request()
        .input('key', sql.NVarChar(100), key)
        .query(`SELECT [value] FROM ${this.configTable} WHERE [key] = @key`);

      if (result.recordset.length > 0 && result.recordset[0]?.value) {
        return String(result.recordset[0].value);
      }
    } catch (err) {
      logger.warn(`[WalletService] Could not read ${key} from db config:`, err);
    }

    try {
      const masterSeed = await akvClient.getMasterSeed();
      const derived = await deriveOmnibusAddress(masterSeed, network);
      masterSeed.fill(0);
      return derived.address;
    } catch {
      return '0x0000000000000000000000000000000000000000';
    }
  }

  /**
   * Get revenue vault address for a network.
   */
  public async getRevenueAddress(network: Network): Promise<string> {
    const key = `${network.toLowerCase()}_revenue_address`;
    const pool = await getPool();

    try {
      const result = await pool
        .request()
        .input('key', sql.NVarChar(100), key)
        .query(`SELECT [value] FROM ${this.configTable} WHERE [key] = @key`);

      if (result.recordset.length > 0 && result.recordset[0]?.value) {
        return String(result.recordset[0].value);
      }
    } catch (err) {
      logger.warn(`[WalletService] Could not read ${key} from db config:`, err);
    }

    try {
      const masterSeed = await akvClient.getMasterSeed();
      const derived = await deriveRevenueAddress(masterSeed, network);
      masterSeed.fill(0);
      return derived.address;
    } catch {
      return '0x0000000000000000000000000000000000000000';
    }
  }

  /**
   * Get gas station address for a network.
   */
  public async getGasStationAddress(network: Network): Promise<string> {
    const key = `${network.toLowerCase()}_gas_station_address`;
    const pool = await getPool();

    try {
      const result = await pool
        .request()
        .input('key', sql.NVarChar(100), key)
        .query(`SELECT [value] FROM ${this.configTable} WHERE [key] = @key`);

      if (result.recordset.length > 0 && result.recordset[0]?.value) {
        return String(result.recordset[0].value);
      }
    } catch (err) {
      logger.warn(`[WalletService] Could not read ${key} from db config:`, err);
    }

    try {
      const masterSeed = await akvClient.getMasterSeed();
      const derived = await deriveGasStationAddress(masterSeed, network);
      masterSeed.fill(0);
      return derived.address;
    } catch {
      return '0x0000000000000000000000000000000000000000';
    }
  }
}

export const walletService = new WalletService();
