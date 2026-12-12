// ============================================================
// src/utils/constants.ts
// ============================================================

import { Network } from '../types/index';

export const REQUIRED_CONFIRMATIONS: Record<string, number> = {
  [Network.ETH]: 12,
  [Network.BSC]: 15,
  [Network.POLYGON]: 128,
  [Network.AVAX]: 2,
  [Network.BTC]: 3,
  [Network.LTC]: 6,
  [Network.DOGE]: 6,
  [Network.TRX]: 19,
  [Network.SOL]: 32,
  [Network.XRP]: 1,
};

/** BIP44 coin_type per network */
export const COIN_TYPE: Record<string, number> = {
  [Network.BTC]: 0,
  [Network.LTC]: 2,
  [Network.DOGE]: 3,
  [Network.ETH]: 60,
  [Network.BSC]: 60,
  [Network.POLYGON]: 60,
  [Network.AVAX]: 60,
  [Network.TRX]: 195,
  [Network.SOL]: 501,
  [Network.XRP]: 144,
};

/** EVM chainId per network */
export const EVM_CHAIN_IDS: Record<string, number> = {
  [Network.ETH]: 1,
  [Network.BSC]: 56,
  [Network.POLYGON]: 137,
  [Network.AVAX]: 43114,
};

/** BIP44 account index per vault type */
export const VAULT_ACCOUNT_INDEX = {
  USER_DEPOSIT: 0,
  OMNIBUS: 1,
  REVENUE: 2,
  GAS_STATION: 3,
} as const;

/** DB table names — prefixed cv_ to avoid collisions */
export const TABLES = {
  USERS: 'cv_users',
  WALLETS: 'cv_wallets',
  DEPOSITS: 'cv_deposits',
  WITHDRAWALS: 'cv_withdrawals',
  INTERNAL_TRANSFERS: 'cv_internal_transfers',
  LEDGER_EVENTS: 'cv_ledger_events',
  CONFIG: 'cv_config',
  API_KEYS: 'cv_api_keys',
  MIGRATIONS: 'cv_migrations',
} as const;

export const RABBITMQ_EXCHANGE = 'custody.events';
export const RABBITMQ_WEBHOOK_QUEUE = 'custody.webhooks';
export const RABBITMQ_DLQ = 'custody.webhooks.dlq';

export const API_VERSION = 'v1';
export const API_PREFIX = `/api/${API_VERSION}`;

/** HMAC algorithm used for request and webhook signing */
export const HMAC_ALGORITHM = 'sha256';

/** Offset added to sequential BIP44 derivation_index to form Fireblocks-compatible numeric Vault IDs */
export const NUMERIC_VAULT_ID_OFFSET = 10_000;

export function toNumericVaultId(derivationIndex: number): string {
  return String(NUMERIC_VAULT_ID_OFFSET + derivationIndex);
}

export function parseNumericVaultIndex(idOrUserId: string): number | null {
  const trimmed = idOrUserId.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num < NUMERIC_VAULT_ID_OFFSET) return null;
  return num - NUMERIC_VAULT_ID_OFFSET;
}

/** Maximum age of a signed request before it's rejected (replay protection) */
export const TIMESTAMP_TOLERANCE_MS = 5 * 60 * 1000; // 5 minutes

/** USD value above which a withdrawal triggers an alert */
export const DEFAULT_WITHDRAWAL_ALERT_USD = 10_000;

/** Default sweep threshold in USD equivalent */
export const DEFAULT_SWEEP_THRESHOLD_USD = 50;

/** Rate limit defaults */
export const RATE_LIMIT_DEFAULTS = {
  STANDARD_WINDOW_MS: 60 * 1000,
  STANDARD_MAX: 100,
  WITHDRAWAL_WINDOW_MS: 60 * 1000,
  WITHDRAWAL_MAX: 10,
  ADMIN_WINDOW_MS: 60 * 1000,
  ADMIN_MAX: 30,
};

/** Pagination defaults */
export const PAGINATION_DEFAULTS = {
  PAGE: 1,
  LIMIT: 20,
  MAX_LIMIT: 100,
};

/** All supported networks (10 chains) */
export const SUPPORTED_NETWORKS: Network[] = [
  Network.ETH,
  Network.BSC,
  Network.POLYGON,
  Network.AVAX,
  Network.BTC,
  Network.LTC,
  Network.DOGE,
  Network.TRX,
  Network.SOL,
  Network.XRP,
];

/** Networks that are EVM-compatible (share EVMAdapter) */
export const EVM_NETWORKS: Network[] = [Network.ETH, Network.BSC, Network.POLYGON, Network.AVAX];

/** Default asset per network (native coin) */
export const NATIVE_ASSET: Record<string, string> = {
  [Network.ETH]: 'ETH',
  [Network.BSC]: 'BNB',
  [Network.POLYGON]: 'POL',
  [Network.AVAX]: 'AVAX',
  [Network.BTC]: 'BTC',
  [Network.LTC]: 'LTC',
  [Network.DOGE]: 'DOGE',
  [Network.TRX]: 'TRX',
  [Network.SOL]: 'SOL',
  [Network.XRP]: 'XRP',
};

/** Decimal places for all supported assets (for fromSmallestUnit/toSmallestUnit conversions) */
export const ASSET_DECIMALS: Record<string, number> = {
  ETH: 18,
  BNB: 18,
  POL: 18,
  MATIC: 18,
  AVAX: 18,
  BTC: 8,
  LTC: 8,
  DOGE: 8,
  TRX: 6,     // SUN
  SOL: 9,     // lamports
  XRP: 6,     // drops
  USDT_ERC20: 6,
  USDT_BEP20: 18,
  USDT_TRC20: 6,
  USDT_POLYGON: 6,
  USDC_ERC20: 6,
  USDC_BSC: 18,
  USDC_POLYGON: 6,
  ADA_BSC: 18,
  ALICE_BSC: 6,
  APE_BSC: 18,
  LINK_BSC: 18,
  SHIB_BSC: 18,
};

export interface TokenContractSpec {
  network: Network;
  contractAddress: string;
  decimals: number;
}

/** Verified mainnet token contracts matching AfricaCrypto Fireblocks workspace */
export const TOKEN_CONTRACTS: Record<string, TokenContractSpec> = {
  USDT_ERC20: { network: Network.ETH, contractAddress: '0xdAC17F958D2ee523a2206206994597C13D831ec7', decimals: 6 },
  USDC_ERC20: { network: Network.ETH, contractAddress: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', decimals: 6 },
  USDT_BEP20: { network: Network.BSC, contractAddress: '0x55d398326f99059fF775485246999027B3197955', decimals: 18 },
  USDC_BSC: { network: Network.BSC, contractAddress: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d', decimals: 18 },
  ADA_BSC: { network: Network.BSC, contractAddress: '0x3EE2200Efb3400fAbB9AacF31297cBdD1d435D47', decimals: 18 },
  ALICE_BSC: { network: Network.BSC, contractAddress: '0xAC51066d7bEC65Dc4589368da368b212745d63E8', decimals: 6 },
  APE_BSC: { network: Network.BSC, contractAddress: '0x8F86A15EC17Cb3369D8B3E666dADBc11DAa82B79', decimals: 18 },
  LINK_BSC: { network: Network.BSC, contractAddress: '0xF8A0BF9cF54Bb92F17374d9e9A321E6a111a51bD', decimals: 18 },
  SHIB_BSC: { network: Network.BSC, contractAddress: '0x2859e4544C4bB03966803b044A93563Bd2D0DD4D', decimals: 18 },
  USDT_POLYGON: { network: Network.POLYGON, contractAddress: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', decimals: 6 },
  USDC_POLYGON: { network: Network.POLYGON, contractAddress: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', decimals: 6 },
  USDT_TRC20: { network: Network.TRX, contractAddress: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t', decimals: 6 },
};
