// ============================================================
// src/services/PortalOverviewService.ts
// Aggregates live custody stats, users, transactions, config,
// and on-chain omnibus / gas balances for the Admin Portal.
// ============================================================

import sql from 'mssql';
import { getPool } from '../db/connection';
import { mockDb } from '../db/mockDb';
import { getAdapter, getRegisteredNetworks } from '../chains/index';
import { fromSmallestUnit } from '../utils/bigDecimal';
import {
  ASSET_DECIMALS,
  NATIVE_ASSET,
  REQUIRED_CONFIRMATIONS,
  SUPPORTED_NETWORKS,
  TABLES,
  TOKEN_CONTRACTS,
} from '../utils/constants';
import { Asset, Network } from '../types/index';
import { WalletService } from './WalletService';
import { WithdrawalService } from './WithdrawalService';

export interface NetworkTreasurySummary {
  network: Network;
  nativeAsset: string;
  requiredConfirmations: number;
  omnibusAddress: string;
  gasStationAddress: string;
  revenueAddress: string;
  gasThreshold: string;
  assets: string[];
}

export interface PortalOverviewData {
  stats: {
    totalUsers: number;
    totalWallets: number;
    totalDeposits: number;
    completedDeposits: number;
    totalWithdrawals: number;
    completedWithdrawals: number;
    failedWithdrawals: number;
    totalSweeps: number;
    activeApiKeys: number;
    supportedNetworks: number;
    supportedAssets: number;
  };
  security: {
    emergencyPause: boolean;
    pauseReason: string | null;
    pauseUpdatedBy: string | null;
    pauseUpdatedAt: string | null;
    sweepThresholdUsd: string;
    withdrawalAlertUsd: string;
    reconciliationCron: string;
  };
  withdrawalFees: Array<{ key: string; value: string; description: string | null }>;
  networks: NetworkTreasurySummary[];
}

export interface NetworkOnChainBalances {
  network: Network;
  nativeAsset: string;
  omnibusAddress: string;
  omnibusBalance: string | null;
  gasStationAddress: string;
  gasStationBalance: string | null;
  gasThreshold: string;
  gasHealthy: boolean | null;
  error?: string;
}

const ALL_PHASE1_ASSETS = [
  'BTC', 'ETH', 'BNB_BSC', 'MATIC_POLYGON', 'AVAX', 'LTC', 'DOGE', 'TRX', 'SOL', 'XRP',
  'USDT_ERC20', 'USDT_BSC', 'USDT_POLYGON', 'USDT_TRX',
  'USDC', 'USDC_BSC', 'USDC_POLYGON',
  'ADA_BSC', 'ALICE_BSC', 'APE_BSC', 'LINK_BSC', 'SHIB_BSC',
];

function getAssetsForNetwork(network: Network): string[] {
  const native = NATIVE_ASSET[network] ?? network;
  const nativeLabel = network === Network.BSC ? 'BNB_BSC' : network === Network.POLYGON ? 'MATIC_POLYGON' : native;
  const tokens = Object.entries(TOKEN_CONTRACTS)
    .filter(([, spec]) => spec.network === network)
    .map(([name]) => {
      if (name === 'USDT_BEP20') return 'USDT_BSC';
      if (name === 'USDT_TRC20') return 'USDT_TRX';
      if (name === 'USDC_ERC20') return 'USDC';
      return name;
    });
  return [nativeLabel, ...tokens];
}

async function isMockPool(pool: unknown): Promise<boolean> {
  return Boolean(pool && (pool as { constructor?: { name?: string } }).constructor?.name === 'MockConnectionPool');
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`RPC timeout after ${ms}ms`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export class PortalOverviewService {
  private walletService = new WalletService();
  private withdrawalService = new WithdrawalService();

  async getOverview(): Promise<PortalOverviewData> {
    const pool = await getPool();
    const mockMode = await isMockPool(pool);

    let totalUsers = 0;
    let totalWallets = 0;
    let totalDeposits = 0;
    let completedDeposits = 0;
    let totalWithdrawals = 0;
    let completedWithdrawals = 0;
    let failedWithdrawals = 0;
    let totalSweeps = 0;
    let activeApiKeys = 0;

    let emergencyPause = false;
    let pauseReason: string | null = null;
    let pauseUpdatedBy: string | null = null;
    let pauseUpdatedAt: string | null = null;
    let sweepThresholdUsd = '50';
    let withdrawalAlertUsd = '10000';
    let reconciliationCron = '0 */6 * * *';
    const configMap = new Map<string, { value: string; description: string | null }>();
    const withdrawalFees: Array<{ key: string; value: string; description: string | null }> = [];

    if (mockMode) {
      totalUsers = mockDb.users.length;
      totalWallets = mockDb.wallets.length;
      totalDeposits = mockDb.deposits.length;
      completedDeposits = mockDb.deposits.filter((d) => d['status'] === 'COMPLETED').length;
      totalWithdrawals = mockDb.withdrawals.length;
      completedWithdrawals = mockDb.withdrawals.filter((w) => w['status'] === 'COMPLETED').length;
      failedWithdrawals = mockDb.withdrawals.filter((w) => w['status'] === 'FAILED').length;
      totalSweeps = mockDb.internalTransfers.length;
      activeApiKeys = mockDb.apiKeys.filter((k) => Boolean(k['is_active'])).length;
      for (const [k, v] of mockDb.config.entries()) {
        configMap.set(k, v);
      }
    } else {
      const [countsRes, configRes] = await Promise.all([
        pool.request().query(`
          SELECT
            (SELECT COUNT(*) FROM ${TABLES.USERS}) AS totalUsers,
            (SELECT COUNT(*) FROM ${TABLES.WALLETS} WHERE is_active = 1) AS totalWallets,
            (SELECT COUNT(*) FROM ${TABLES.DEPOSITS}) AS totalDeposits,
            (SELECT COUNT(*) FROM ${TABLES.DEPOSITS} WHERE status = 'COMPLETED') AS completedDeposits,
            (SELECT COUNT(*) FROM ${TABLES.WITHDRAWALS}) AS totalWithdrawals,
            (SELECT COUNT(*) FROM ${TABLES.WITHDRAWALS} WHERE status = 'COMPLETED') AS completedWithdrawals,
            (SELECT COUNT(*) FROM ${TABLES.WITHDRAWALS} WHERE status = 'FAILED') AS failedWithdrawals,
            (SELECT COUNT(*) FROM ${TABLES.INTERNAL_TRANSFERS}) AS totalSweeps,
            (SELECT COUNT(*) FROM ${TABLES.API_KEYS} WHERE is_active = 1) AS activeApiKeys
        `),
        pool.request().query(`
          SELECT [key], [value], description, updated_by, updated_at
          FROM ${TABLES.CONFIG}
          ORDER BY [key]
        `),
      ]);

      const c = (countsRes.recordset[0] ?? {}) as Record<string, unknown>;
      totalUsers = Number(c['totalUsers'] ?? 0);
      totalWallets = Number(c['totalWallets'] ?? 0);
      totalDeposits = Number(c['totalDeposits'] ?? 0);
      completedDeposits = Number(c['completedDeposits'] ?? 0);
      totalWithdrawals = Number(c['totalWithdrawals'] ?? 0);
      completedWithdrawals = Number(c['completedWithdrawals'] ?? 0);
      failedWithdrawals = Number(c['failedWithdrawals'] ?? 0);
      totalSweeps = Number(c['totalSweeps'] ?? 0);
      activeApiKeys = Number(c['activeApiKeys'] ?? 0);

      for (const row of configRes.recordset as Array<Record<string, unknown>>) {
        const key = String(row['key']);
        const value = String(row['value'] ?? '');
        const description = row['description'] ? String(row['description']) : null;
        configMap.set(key, { value, description });
        if (key === 'emergency_pause') {
          pauseUpdatedBy = row['updated_by'] ? String(row['updated_by']) : null;
          pauseUpdatedAt = row['updated_at'] ? new Date(String(row['updated_at'])).toISOString() : null;
        }
      }
    }

    const pauseCfg = configMap.get('emergency_pause');
    emergencyPause = pauseCfg?.value === 'true';
    pauseReason = pauseCfg?.description ?? null;
    sweepThresholdUsd = configMap.get('sweep_threshold_usd')?.value ?? '50';
    withdrawalAlertUsd = configMap.get('withdrawal_alert_threshold_usd')?.value ?? '10000';
    reconciliationCron = configMap.get('reconciliation_cron')?.value ?? '0 */6 * * *';

    for (const [k, v] of configMap.entries()) {
      if (k.startsWith('withdrawal_fee_')) {
        withdrawalFees.push({ key: k, value: v.value, description: v.description });
      }
    }

    const networks = await Promise.all(
      SUPPORTED_NETWORKS.map(async (network): Promise<NetworkTreasurySummary> => {
        const nativeAsset = NATIVE_ASSET[network] ?? network;
        const [omnibusAddress, gasStationAddress, revenueAddress] = await Promise.all([
          this.walletService.getOmnibusAddress(network),
          this.walletService.getGasStationAddress(network),
          this.walletService.getRevenueAddress(network),
        ]);
        const thresholdCfg = configMap.get(`gas_alert_threshold_${nativeAsset.toLowerCase()}`);
        const envThreshold = process.env[`GAS_ALERT_THRESHOLD_${nativeAsset.toUpperCase()}`];
        return {
          network,
          nativeAsset,
          requiredConfirmations: REQUIRED_CONFIRMATIONS[network] ?? 12,
          omnibusAddress,
          gasStationAddress,
          revenueAddress,
          gasThreshold: thresholdCfg?.value ?? envThreshold ?? '0.01',
          assets: getAssetsForNetwork(network),
        };
      }),
    );

    return {
      stats: {
        totalUsers,
        totalWallets,
        totalDeposits,
        completedDeposits,
        totalWithdrawals,
        completedWithdrawals,
        failedWithdrawals,
        totalSweeps,
        activeApiKeys,
        supportedNetworks: SUPPORTED_NETWORKS.length,
        supportedAssets: ALL_PHASE1_ASSETS.length,
      },
      security: {
        emergencyPause,
        pauseReason,
        pauseUpdatedBy,
        pauseUpdatedAt,
        sweepThresholdUsd,
        withdrawalAlertUsd,
        reconciliationCron,
      },
      withdrawalFees,
      networks,
    };
  }

  async getOnChainBalances(): Promise<NetworkOnChainBalances[]> {
    const overview = await this.getOverview();
    const registered = new Set(getRegisteredNetworks());

    return Promise.all(
      overview.networks.map(async (net): Promise<NetworkOnChainBalances> => {
        if (!registered.has(net.network)) {
          return {
            network: net.network,
            nativeAsset: net.nativeAsset,
            omnibusAddress: net.omnibusAddress,
            omnibusBalance: null,
            gasStationAddress: net.gasStationAddress,
            gasStationBalance: null,
            gasThreshold: net.gasThreshold,
            gasHealthy: null,
            error: 'Adapter not registered',
          };
        }

        try {
          const adapter = getAdapter(net.network);
          const decimals = ASSET_DECIMALS[net.nativeAsset] ?? 18;
          const [omniRaw, gasRaw] = await Promise.all([
            withTimeout(adapter.getBalance(net.omnibusAddress), 4500),
            withTimeout(adapter.getBalance(net.gasStationAddress), 4500),
          ]);
          const omnibusBalance = fromSmallestUnit(omniRaw, decimals);
          const gasStationBalance = fromSmallestUnit(gasRaw, decimals);
          const gasHealthy = Number(gasStationBalance) >= Number(net.gasThreshold);

          return {
            network: net.network,
            nativeAsset: net.nativeAsset,
            omnibusAddress: net.omnibusAddress,
            omnibusBalance,
            gasStationAddress: net.gasStationAddress,
            gasStationBalance,
            gasThreshold: net.gasThreshold,
            gasHealthy,
          };
        } catch (err) {
          return {
            network: net.network,
            nativeAsset: net.nativeAsset,
            omnibusAddress: net.omnibusAddress,
            omnibusBalance: null,
            gasStationAddress: net.gasStationAddress,
            gasStationBalance: null,
            gasThreshold: net.gasThreshold,
            gasHealthy: null,
            error: err instanceof Error ? err.message : String(err),
          };
        }
      }),
    );
  }

  async getUsers(search?: string, limit = 50): Promise<Array<Record<string, unknown>>> {
    const pool = await getPool();
    if (await isMockPool(pool)) {
      const q = (search ?? '').trim().toLowerCase();
      return mockDb.users
        .filter((u) => !q || String(u['external_user_id'] ?? '').toLowerCase().includes(q))
        .slice(0, limit)
        .map((u) => ({
          id: u['id'],
          externalUserId: u['external_user_id'],
          derivationIndex: u['derivation_index'],
          walletCount: mockDb.wallets.filter((w) => w['user_id'] === u['id']).length,
          createdAt: u['created_at'],
        }));
    }

    const req = pool.request().input('limit', sql.Int, Math.min(Math.max(limit, 1), 200));
    const whereClause = search && search.trim().length > 0
      ? `WHERE u.external_user_id LIKE @search`
      : '';
    if (search && search.trim().length > 0) {
      req.input('search', sql.NVarChar(120), `%${search.trim()}%`);
    }

    const result = await req.query(`
      SELECT TOP (@limit)
        u.id,
        u.external_user_id AS externalUserId,
        u.derivation_index AS derivationIndex,
        u.created_at AS createdAt,
        COUNT(w.id) AS walletCount
      FROM ${TABLES.USERS} u
      LEFT JOIN ${TABLES.WALLETS} w ON w.user_id = u.id AND w.is_active = 1
      ${whereClause}
      GROUP BY u.id, u.external_user_id, u.derivation_index, u.created_at
      ORDER BY u.created_at DESC
    `);

    return result.recordset as Array<Record<string, unknown>>;
  }

  async getUserDetail(externalUserId: string): Promise<{
    externalUserId: string;
    wallets: Awaited<ReturnType<WalletService['getUserWallets']>>;
    balances: Awaited<ReturnType<WithdrawalService['getUserBalance']>>;
    withdrawals: Awaited<ReturnType<WithdrawalService['getWithdrawalsByUser']>>;
  }> {
    const [wallets, balances, withdrawals] = await Promise.all([
      this.walletService.getUserWallets(externalUserId),
      this.withdrawalService.getUserBalance(externalUserId),
      this.withdrawalService.getWithdrawalsByUser(externalUserId),
    ]);
    return {
      externalUserId,
      wallets,
      balances,
      withdrawals: withdrawals.slice(0, 15),
    };
  }

  async getTransactions(limit = 30): Promise<{
    deposits: Array<Record<string, unknown>>;
    withdrawals: Array<Record<string, unknown>>;
    sweeps: Array<Record<string, unknown>>;
  }> {
    const pool = await getPool();
    if (await isMockPool(pool)) {
      return {
        deposits: [...mockDb.deposits].reverse().slice(0, limit),
        withdrawals: [...mockDb.withdrawals].reverse().slice(0, limit),
        sweeps: [...mockDb.internalTransfers].reverse().slice(0, limit),
      };
    }

    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const [depRes, wdRes, swRes] = await Promise.all([
      pool.request().input('limit', sql.Int, safeLimit).query(`
        SELECT TOP (@limit)
          d.id, u.external_user_id AS externalUserId, d.network, d.asset,
          d.amount, d.confirmations, d.status, d.tx_hash AS txHash, d.detected_at AS createdAt
        FROM ${TABLES.DEPOSITS} d
        LEFT JOIN ${TABLES.WALLETS} w ON d.wallet_id = w.id
        LEFT JOIN ${TABLES.USERS} u ON w.user_id = u.id
        ORDER BY d.detected_at DESC
      `),
      pool.request().input('limit', sql.Int, safeLimit).query(`
        SELECT TOP (@limit)
          wd.id, u.external_user_id AS externalUserId, wd.network, wd.asset,
          wd.gross_amount AS grossAmount, wd.fee_charged AS feeAmount, wd.net_amount_sent AS netAmount,
          wd.destination_address AS destinationAddress, wd.status, wd.tx_hash AS txHash, wd.requested_at AS createdAt
        FROM ${TABLES.WITHDRAWALS} wd
        LEFT JOIN ${TABLES.USERS} u ON wd.user_id = u.id
        ORDER BY wd.requested_at DESC
      `),
      pool.request().input('limit', sql.Int, safeLimit).query(`
        SELECT TOP (@limit)
          t.id, t.network, t.asset, t.amount, t.from_address AS fromAddress,
          t.to_address AS toAddress, t.status, t.tx_hash AS txHash, t.created_at AS createdAt
        FROM ${TABLES.INTERNAL_TRANSFERS} t
        ORDER BY t.created_at DESC
      `),
    ]);

    return {
      deposits: depRes.recordset as Array<Record<string, unknown>>,
      withdrawals: wdRes.recordset as Array<Record<string, unknown>>,
      sweeps: swRes.recordset as Array<Record<string, unknown>>,
    };
  }
}

export const PHASE1_ASSETS_CATALOG: Array<{
  asset: Asset | string;
  network: Network;
  type: 'Native' | 'Token';
  decimals: number;
  contract: string | null;
}> = [
  { asset: 'BTC', network: Network.BTC, type: 'Native', decimals: 8, contract: null },
  { asset: 'ETH', network: Network.ETH, type: 'Native', decimals: 18, contract: null },
  { asset: 'BNB_BSC', network: Network.BSC, type: 'Native', decimals: 18, contract: null },
  { asset: 'MATIC_POLYGON', network: Network.POLYGON, type: 'Native', decimals: 18, contract: null },
  { asset: 'AVAX', network: Network.AVAX, type: 'Native', decimals: 18, contract: null },
  { asset: 'LTC', network: Network.LTC, type: 'Native', decimals: 8, contract: null },
  { asset: 'DOGE', network: Network.DOGE, type: 'Native', decimals: 8, contract: null },
  { asset: 'TRX', network: Network.TRX, type: 'Native', decimals: 6, contract: null },
  { asset: 'SOL', network: Network.SOL, type: 'Native', decimals: 9, contract: null },
  { asset: 'XRP', network: Network.XRP, type: 'Native', decimals: 6, contract: null },
  { asset: 'USDT_ERC20', network: Network.ETH, type: 'Token', decimals: 6, contract: TOKEN_CONTRACTS['USDT_ERC20']?.contractAddress ?? null },
  { asset: 'USDT_BSC', network: Network.BSC, type: 'Token', decimals: 18, contract: TOKEN_CONTRACTS['USDT_BEP20']?.contractAddress ?? null },
  { asset: 'USDT_POLYGON', network: Network.POLYGON, type: 'Token', decimals: 6, contract: TOKEN_CONTRACTS['USDT_POLYGON']?.contractAddress ?? null },
  { asset: 'USDT_TRX', network: Network.TRX, type: 'Token', decimals: 6, contract: TOKEN_CONTRACTS['USDT_TRC20']?.contractAddress ?? null },
  { asset: 'USDC', network: Network.ETH, type: 'Token', decimals: 6, contract: TOKEN_CONTRACTS['USDC_ERC20']?.contractAddress ?? null },
  { asset: 'USDC_BSC', network: Network.BSC, type: 'Token', decimals: 18, contract: TOKEN_CONTRACTS['USDC_BSC']?.contractAddress ?? null },
  { asset: 'USDC_POLYGON', network: Network.POLYGON, type: 'Token', decimals: 6, contract: TOKEN_CONTRACTS['USDC_POLYGON']?.contractAddress ?? null },
  { asset: 'ADA_BSC', network: Network.BSC, type: 'Token', decimals: 18, contract: TOKEN_CONTRACTS['ADA_BSC']?.contractAddress ?? null },
  { asset: 'ALICE_BSC', network: Network.BSC, type: 'Token', decimals: 6, contract: TOKEN_CONTRACTS['ALICE_BSC']?.contractAddress ?? null },
  { asset: 'APE_BSC', network: Network.BSC, type: 'Token', decimals: 18, contract: TOKEN_CONTRACTS['APE_BSC']?.contractAddress ?? null },
  { asset: 'LINK_BSC', network: Network.BSC, type: 'Token', decimals: 18, contract: TOKEN_CONTRACTS['LINK_BSC']?.contractAddress ?? null },
  { asset: 'SHIB_BSC', network: Network.BSC, type: 'Token', decimals: 18, contract: TOKEN_CONTRACTS['SHIB_BSC']?.contractAddress ?? null },
];
