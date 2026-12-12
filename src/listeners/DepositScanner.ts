// ============================================================
// src/listeners/DepositScanner.ts
// Scans all 10 supported mainnets for incoming user deposits
// (both native coins and whitelisted tokens) and feeds them
// into DepositService for confirmation tracking & webhooks.
// ============================================================

import { getPool, sql } from '../db/connection';
import { DepositService } from '../services/DepositService';
import { WalletService } from '../services/WalletService';
import { Asset, Network } from '../types/index';
import { fromSmallestUnit, toSmallestUnit } from '../utils/bigDecimal';
import { config } from '../utils/config';
import {
  ASSET_DECIMALS,
  NATIVE_ASSET,
  TABLES,
  TOKEN_CONTRACTS,
} from '../utils/constants';
import { logger } from '../utils/logger';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const TronWeb = require('tronweb');

const EVM_INITIAL_LOOKBACK: Record<string, number> = {
  [Network.BSC]: 100_000,      // ~10-12h on BSC
  [Network.POLYGON]: 30_000,   // ~16h on Polygon
  [Network.AVAX]: 15_000,      // ~8h on Avalanche
  [Network.ETH]: 3_000,        // ~10h on Ethereum
};

const ERC20_TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const MAX_KNOWN_CACHE = 5_000;

interface ActiveWalletRow {
  walletId: string;
  address: string;
  externalUserId: string;
}

interface TokenWhitelistEntry {
  asset: Asset;
  decimals: number;
}

export class DepositScanner {
  private readonly network: string;
  private readonly depositService: DepositService;
  private readonly walletService: WalletService;
  private readonly seenTxHashes = new Set<string>();
  private lastScannedBlock: number | null = null;
  private cachedGasStation: string | null = null;

  constructor(
    network: string,
    depositService = new DepositService(),
    walletService = new WalletService(),
  ) {
    this.network = network;
    this.depositService = depositService;
    this.walletService = walletService;
  }

  /**
   * Scan the configured network for any newly arrived deposits to active user wallets.
   */
  async scan(): Promise<number> {
    const pool = await getPool();
    if ((pool as { constructor?: { name?: string } })?.constructor?.name === 'MockConnectionPool') {
      return 0;
    }

    const wallets = await this.loadActiveUserWallets(pool);
    if (wallets.length === 0) return 0;

    if (!this.cachedGasStation) {
      try {
        this.cachedGasStation = await this.walletService.getGasStationAddress(this.network as Network);
      } catch {
        this.cachedGasStation = '';
      }
    }

    switch (this.network) {
      case Network.ETH:
      case Network.BSC:
      case Network.POLYGON:
      case Network.AVAX:
        return this.scanEvm(wallets);
      case Network.BTC:
      case Network.LTC:
      case Network.DOGE:
        return this.scanUtxo(wallets);
      case Network.TRX:
        return this.scanTron(wallets);
      case Network.SOL:
        return this.scanSolana(wallets);
      case Network.XRP:
        return this.scanXrp(wallets);
      default:
        return 0;
    }
  }

  private async loadActiveUserWallets(pool: any): Promise<ActiveWalletRow[]> {
    const res = await pool.request()
      .input('network', sql.NVarChar(20), this.network)
      .query(`
        SELECT w.id AS walletId, w.address, u.external_user_id AS externalUserId
        FROM ${TABLES.WALLETS} w
        INNER JOIN ${TABLES.USERS} u ON w.user_id = u.id
        WHERE w.network = @network AND w.is_active = 1 AND u.derivation_index >= 0
      `);
    return (res.recordset ?? []) as ActiveWalletRow[];
  }

  private rememberTx(txHash: string): boolean {
    const key = txHash.toLowerCase();
    if (this.seenTxHashes.has(key)) return false;
    if (this.seenTxHashes.size >= MAX_KNOWN_CACHE) {
      this.seenTxHashes.clear();
    }
    this.seenTxHashes.add(key);
    return true;
  }

  private getEvmRpcUrl(): string | undefined {
    const map: Record<string, string | undefined> = {
      [Network.ETH]: config.ALCHEMY_ETH_RPC,
      [Network.BSC]: config.ALCHEMY_BSC_RPC,
      [Network.POLYGON]: config.ALCHEMY_POLYGON_RPC,
      [Network.AVAX]: config.ALCHEMY_AVAX_RPC,
    };
    return map[this.network];
  }

  private getTokenWhitelist(): Map<string, TokenWhitelistEntry> {
    const map = new Map<string, TokenWhitelistEntry>();
    for (const [assetName, spec] of Object.entries(TOKEN_CONTRACTS)) {
      if (spec.network === this.network) {
        map.set(spec.contractAddress.toLowerCase(), {
          asset: assetName as Asset,
          decimals: spec.decimals,
        });
      }
    }
    return map;
  }

  private async evmRpc(rpcUrl: string, method: string, params: unknown[]): Promise<unknown> {
    const res = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(12_000),
    });
    const json = await res.json() as { result?: unknown; error?: { code?: number; message?: string } };
    if (json.error) {
      const err = new Error(json.error.message || `RPC error ${method}`);
      (err as { code?: number }).code = json.error.code;
      throw err;
    }
    return json.result;
  }

  private async scanEvm(wallets: ActiveWalletRow[]): Promise<number> {
    const rpcUrl = this.getEvmRpcUrl();
    if (!rpcUrl) return 0;

    const latestHex = String(await this.evmRpc(rpcUrl, 'eth_blockNumber', []));
    const latestBlock = parseInt(latestHex, 16);
    if (!Number.isFinite(latestBlock) || latestBlock <= 0) return 0;

    const lookback = EVM_INITIAL_LOOKBACK[this.network] ?? 5_000;
    const fromBlock = this.lastScannedBlock === null
      ? Math.max(0, latestBlock - lookback)
      : Math.max(0, this.lastScannedBlock - 10);
    const fromHex = '0x' + fromBlock.toString(16);

    const tokenWhitelist = this.getTokenWhitelist();
    const nativeAsset = (NATIVE_ASSET[this.network] ?? this.network) as Asset;
    const nativeDecimals = ASSET_DECIMALS[nativeAsset] ?? 18;
    const gasLower = (this.cachedGasStation ?? '').toLowerCase();
    let recorded = 0;

    // Scan wallets gently (2 at a time with 120ms spacing) to stay under Alchemy CU/s limits
    for (let i = 0; i < wallets.length; i += 2) {
      const batch = wallets.slice(i, i + 2);
      const counts = await Promise.all(
        batch.map((w) => this.scanSingleEvmWallet(rpcUrl, w, fromHex, tokenWhitelist, nativeAsset, nativeDecimals, gasLower)),
      );
      for (const c of counts) recorded += c;
      if (i + 2 < wallets.length) {
        await new Promise((r) => setTimeout(r, 120));
      }
    }

    this.lastScannedBlock = latestBlock;
    return recorded;
  }

  private async scanSingleEvmWallet(
    rpcUrl: string,
    wallet: ActiveWalletRow,
    fromHex: string,
    tokenWhitelist: Map<string, TokenWhitelistEntry>,
    nativeAsset: Asset,
    nativeDecimals: number,
    gasLower: string,
  ): Promise<number> {
    try {
      const result = await this.evmRpc(rpcUrl, 'alchemy_getAssetTransfers', [{
        fromBlock: fromHex,
        toBlock: 'latest',
        toAddress: wallet.address,
        category: ['external', 'erc20'],
        excludeZeroValue: true,
        withMetadata: false,
      }]) as {
        transfers?: Array<{
          hash: string;
          from?: string;
          category?: string;
          value?: number;
          rawContract?: { value?: string; address?: string; decimal?: string };
        }>;
      };

      let recorded = 0;
      for (const tx of result?.transfers ?? []) {
        if (!tx.hash) continue;
        const fromLower = (tx.from ?? '').toLowerCase();
        if (tx.category === 'external' && gasLower && fromLower === gasLower) {
          continue; // Never credit Gas Station top-ups as user deposits
        }

        let asset: Asset;
        let decimals: number;

        if (tx.category === 'erc20') {
          const contractLower = (tx.rawContract?.address ?? '').toLowerCase();
          const whitelisted = tokenWhitelist.get(contractLower);
          if (!whitelisted) continue; // Ignore unapproved / spoof tokens
          asset = whitelisted.asset;
          decimals = whitelisted.decimals;
        } else if (tx.category === 'external') {
          asset = nativeAsset;
          decimals = nativeDecimals;
        } else {
          continue;
        }

        const amount = this.parseTransferAmount(tx.rawContract?.value, tx.value, decimals);
        if (!amount || amount === '0') continue;
        if (!this.rememberTx(tx.hash)) continue;

        await this.depositService.recordDetectedDeposit({
          walletId: wallet.walletId,
          txHash: tx.hash,
          asset,
          network: this.network as Network,
          amount,
        });
        recorded += 1;
      }
      return recorded;
    } catch (err) {
      // Fallback to standard eth_getLogs for ERC-20 transfers if non-Alchemy RPC is used
      if ((err as { code?: number })?.code === -32601) {
        return this.scanEvmWalletViaLogs(rpcUrl, wallet, tokenWhitelist);
      }
      logger.warn('[DepositScanner] EVM scan wallet error', {
        network: this.network,
        address: wallet.address,
        error: err instanceof Error ? err.message : String(err),
      });
      return 0;
    }
  }

  private async scanEvmWalletViaLogs(
    rpcUrl: string,
    wallet: ActiveWalletRow,
    tokenWhitelist: Map<string, TokenWhitelistEntry>,
  ): Promise<number> {
    const contracts = Array.from(tokenWhitelist.keys());
    if (contracts.length === 0) return 0;

    const latestHex = String(await this.evmRpc(rpcUrl, 'eth_blockNumber', []));
    const latestBlock = parseInt(latestHex, 16);
    const startBlock = Math.max(0, latestBlock - 400);
    const paddedTo = '0x' + wallet.address.toLowerCase().replace(/^0x/, '').padStart(64, '0');

    const logs = await this.evmRpc(rpcUrl, 'eth_getLogs', [{
      fromBlock: '0x' + startBlock.toString(16),
      toBlock: 'latest',
      address: contracts,
      topics: [ERC20_TRANSFER_TOPIC, null, paddedTo],
    }]) as Array<{ transactionHash: string; address: string; data: string }>;

    let recorded = 0;
    for (const log of logs ?? []) {
      const spec = tokenWhitelist.get((log.address ?? '').toLowerCase());
      if (!spec || !log.transactionHash) continue;
      const amount = this.parseTransferAmount(log.data, undefined, spec.decimals);
      if (!amount || amount === '0') continue;
      if (!this.rememberTx(log.transactionHash)) continue;

      await this.depositService.recordDetectedDeposit({
        walletId: wallet.walletId,
        txHash: log.transactionHash,
        asset: spec.asset,
        network: this.network as Network,
        amount,
      });
      recorded += 1;
    }
    return recorded;
  }

  private parseTransferAmount(rawHex: string | undefined, fallbackNum: number | undefined, decimals: number): string {
    if (rawHex && rawHex !== '0x') {
      try {
        const rawBig = BigInt(rawHex);
        if (rawBig <= 0n) return '0';
        return fromSmallestUnit(rawBig, decimals);
      } catch {
        // fall through
      }
    }
    if (fallbackNum && fallbackNum > 0) {
      const normalized = fromSmallestUnit(toSmallestUnit(String(fallbackNum), decimals), decimals);
      return normalized;
    }
    return '0';
  }

  private async scanUtxo(wallets: ActiveWalletRow[]): Promise<number> {
    const rpcMap: Record<string, string | undefined> = {
      [Network.BTC]: config.BITCOIN_RPC_URL,
      [Network.LTC]: config.LITECOIN_RPC_URL,
      [Network.DOGE]: config.DOGECOIN_RPC_URL,
    };
    const rpcUrl = (rpcMap[this.network] ?? '').replace(/\/+$/, '');
    if (!rpcUrl) return 0;

    const asset = this.network as Asset;
    const isBlockCypher = rpcUrl.includes('api.blockcypher.com');
    let recorded = 0;

    for (let wi = 0; wi < wallets.length; wi++) {
      const wallet = wallets[wi]!;
      if (wi > 0) {
        await new Promise((r) => setTimeout(r, 200));
      }
      try {
        if (isBlockCypher) {
          const res = await fetch(`${rpcUrl}/addrs/${wallet.address}?unspentOnly=true`, {
            signal: AbortSignal.timeout(10_000),
          });
          if (!res.ok) continue;
          const data = await res.json() as {
            txrefs?: Array<{ tx_hash: string; tx_output_n: number; value: number }>;
          };
          const sums = new Map<string, bigint>();
          for (const ref of data.txrefs ?? []) {
            if (ref.tx_output_n < 0 || !ref.value || ref.value <= 0) continue;
            sums.set(ref.tx_hash, (sums.get(ref.tx_hash) ?? 0n) + BigInt(ref.value));
          }
          for (const [txHash, sats] of sums.entries()) {
            if (!this.rememberTx(txHash)) continue;
            await this.depositService.recordDetectedDeposit({
              walletId: wallet.walletId,
              txHash,
              asset,
              network: this.network as Network,
              amount: fromSmallestUnit(sats, 8),
            });
            recorded += 1;
          }
        } else {
          const res = await fetch(`${rpcUrl}/address/${wallet.address}/txs`, {
            signal: AbortSignal.timeout(10_000),
          });
          if (!res.ok) continue;
          const txs = await res.json() as Array<{
            txid: string;
            vout?: Array<{ scriptpubkey_address?: string; value?: number }>;
          }>;
          for (const tx of (txs ?? []).slice(0, 15)) {
            let sats = 0n;
            for (const out of tx.vout ?? []) {
              if (out.scriptpubkey_address === wallet.address && out.value && out.value > 0) {
                sats += BigInt(out.value);
              }
            }
            if (sats <= 0n || !this.rememberTx(tx.txid)) continue;
            await this.depositService.recordDetectedDeposit({
              walletId: wallet.walletId,
              txHash: tx.txid,
              asset,
              network: this.network as Network,
              amount: fromSmallestUnit(sats, 8),
            });
            recorded += 1;
          }
        }
      } catch (err) {
        logger.warn('[DepositScanner] UTXO scan error', {
          network: this.network,
          address: wallet.address,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    return recorded;
  }

  private async scanTron(wallets: ActiveWalletRow[]): Promise<number> {
    const trc20UsdtContract = TOKEN_CONTRACTS['USDT_TRC20']?.contractAddress ?? '';
    const gasAddr = this.cachedGasStation ?? '';
    const headers: Record<string, string> = config.TRON_API_KEY
      ? { 'TRON-PRO-API-KEY': config.TRON_API_KEY }
      : {};
    let recorded = 0;

    for (let wi = 0; wi < wallets.length; wi++) {
      const wallet = wallets[wi]!;
      if (wi > 0) {
        await new Promise((r) => setTimeout(r, 200));
      }
      try {
        let hexAddr = '';
        try {
          hexAddr = String(TronWeb.address.toHex(wallet.address)).toLowerCase();
        } catch {
          hexAddr = '';
        }

        // 1. Native TRX incoming transfers
        const trxRes = await fetch(
          `https://api.trongrid.io/v1/accounts/${wallet.address}/transactions?only_to=true&limit=10`,
          { headers, signal: AbortSignal.timeout(10_000) },
        );
        if (trxRes.ok) {
          const trxJson = await trxRes.json() as {
            data?: Array<{
              txID: string;
              raw_data?: {
                contract?: Array<{
                  type?: string;
                  parameter?: {
                    value?: { amount?: number; owner_address?: string; to_address?: string };
                  };
                }>;
              };
            }>;
          };
          for (const tx of trxJson.data ?? []) {
            const c = tx.raw_data?.contract?.[0];
            if (c?.type !== 'TransferContract') continue;
            const val = c.parameter?.value;
            const toHex = String(val?.to_address ?? '').toLowerCase();
            if (!val?.amount || val.amount <= 0) continue;
            if (hexAddr && toHex && toHex !== hexAddr) continue;

            if (gasAddr) {
              try {
                const ownerBase58 = TronWeb.address.fromHex(val.owner_address ?? '');
                if (ownerBase58 === gasAddr) continue;
              } catch { /* ignore */ }
            }

            if (!this.rememberTx(tx.txID)) continue;
            await this.depositService.recordDetectedDeposit({
              walletId: wallet.walletId,
              txHash: tx.txID,
              asset: Asset.TRX,
              network: Network.TRX,
              amount: fromSmallestUnit(BigInt(val.amount), 6),
            });
            recorded += 1;
          }
        }

        // 2. Whitelisted TRC-20 (USDT_TRC20) transfers
        const trc20Res = await fetch(
          `https://api.trongrid.io/v1/accounts/${wallet.address}/transactions/trc20?only_to=true&limit=10`,
          { headers, signal: AbortSignal.timeout(10_000) },
        );
        if (trc20Res.ok) {
          const trc20Json = await trc20Res.json() as {
            data?: Array<{
              transaction_id: string;
              to: string;
              value: string;
              token_info?: { address?: string; decimals?: number };
            }>;
          };
          for (const tx of trc20Json.data ?? []) {
            if (tx.to !== wallet.address) continue;
            if (tx.token_info?.address !== trc20UsdtContract) continue;
            const rawAmt = BigInt(tx.value || '0');
            if (rawAmt <= 0n || !this.rememberTx(tx.transaction_id)) continue;

            await this.depositService.recordDetectedDeposit({
              walletId: wallet.walletId,
              txHash: tx.transaction_id,
              asset: Asset.USDT_TRC20,
              network: Network.TRX,
              amount: fromSmallestUnit(rawAmt, 6),
            });
            recorded += 1;
          }
        }
      } catch (err) {
        logger.warn('[DepositScanner] Tron scan error', {
          address: wallet.address,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    return recorded;
  }

  private async scanSolana(wallets: ActiveWalletRow[]): Promise<number> {
    if (!config.SOLANA_RPC_URL) return 0;
    const rpcUrl = config.SOLANA_RPC_URL;
    let recorded = 0;

    const solRpc = async (method: string, params: unknown[]): Promise<unknown> => {
      const res = await fetch(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: AbortSignal.timeout(10_000),
      });
      const json = await res.json() as { result?: unknown; error?: { message?: string } };
      if (json.error) throw new Error(json.error.message || method);
      return json.result;
    };

    for (let wi = 0; wi < wallets.length; wi++) {
      const wallet = wallets[wi]!;
      if (wi > 0) {
        await new Promise((r) => setTimeout(r, 200));
      }
      try {
        const sigs = await solRpc('getSignaturesForAddress', [wallet.address, { limit: 10 }]) as Array<{
          signature: string;
          err: unknown;
        }>;
        for (const sigInfo of sigs ?? []) {
          if (sigInfo.err || this.seenTxHashes.has(sigInfo.signature.toLowerCase())) continue;
          const tx = await solRpc('getTransaction', [
            sigInfo.signature,
            { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' },
          ]) as {
            meta?: { preBalances?: number[]; postBalances?: number[] };
            transaction?: { message?: { accountKeys?: Array<{ pubkey?: string }> } };
          } | null;
          if (!tx?.meta) {
            this.rememberTx(sigInfo.signature);
            continue;
          }
          const keys = tx.transaction?.message?.accountKeys ?? [];
          const idx = keys.findIndex((k) => k?.pubkey === wallet.address);
          if (idx < 0) {
            this.rememberTx(sigInfo.signature);
            continue;
          }
          const pre = BigInt(tx.meta.preBalances?.[idx] ?? 0);
          const post = BigInt(tx.meta.postBalances?.[idx] ?? 0);
          const delta = post - pre;
          if (delta <= 0n) {
            this.rememberTx(sigInfo.signature);
            continue;
          }
          if (!this.rememberTx(sigInfo.signature)) continue;

          await this.depositService.recordDetectedDeposit({
            walletId: wallet.walletId,
            txHash: sigInfo.signature,
            asset: Asset.SOL,
            network: Network.SOL,
            amount: fromSmallestUnit(delta, 9),
          });
          recorded += 1;
        }
      } catch (err) {
        logger.warn('[DepositScanner] Solana scan error', {
          address: wallet.address,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    return recorded;
  }

  private async scanXrp(wallets: ActiveWalletRow[]): Promise<number> {
    if (!config.XRP_WS_URL) return 0;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Client: XrplClient } = require('xrpl') as typeof import('xrpl');
    const client = new XrplClient(config.XRP_WS_URL);
    let recorded = 0;

    try {
      await client.connect();
      for (const wallet of wallets) {
        try {
          const res = await client.request({
            command: 'account_tx',
            account: wallet.address,
            limit: 10,
          });
          for (const item of res.result.transactions ?? []) {
            const tx = (item.tx ?? (item as { tx_json?: unknown }).tx_json) as {
              TransactionType?: string;
              Destination?: string;
              Amount?: string | unknown;
              hash?: string;
            } | undefined;
            const hash = tx?.hash ?? (item as { hash?: string }).hash;
            if (!item.validated || !hash || tx?.TransactionType !== 'Payment') continue;
            if (tx.Destination !== wallet.address || typeof tx.Amount !== 'string') continue;
            const drops = BigInt(tx.Amount);
            if (drops <= 0n || !this.rememberTx(hash)) continue;

            await this.depositService.recordDetectedDeposit({
              walletId: wallet.walletId,
              txHash: hash,
              asset: Asset.XRP,
              network: Network.XRP,
              amount: fromSmallestUnit(drops, 6),
            });
            recorded += 1;
          }
        } catch (err) {
          const code = (err as { data?: { error?: string } })?.data?.error;
          if (code !== 'actNotFound') {
            logger.warn('[DepositScanner] XRP wallet scan error', {
              address: wallet.address,
              error: err instanceof Error ? err.message : String(err),
            });
          }
        }
      }
    } catch (err) {
      logger.warn('[DepositScanner] XRP connect error', {
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      await client.disconnect().catch(() => undefined);
    }
    return recorded;
  }
}
