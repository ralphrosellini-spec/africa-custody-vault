import dotenv from 'dotenv';
import { z } from 'zod';

// Load .env file for local development
dotenv.config();

export const configSchema = z.object({
  // Server
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'http', 'verbose', 'debug', 'silly']).default('info'),

  // Database (AWS RDS SQL Server)
  DB_SERVER: z.string().default(process.env['DB_HOST'] ?? 'localhost'),
  DB_PORT: z.coerce.number().int().positive().default(1433),
  DB_NAME: z.string().default('VaultDB'),
  DB_USER: z.string().default('sa'),
  DB_PASSWORD: z.string().default('YourStrong@Password1'),
  DB_ENCRYPT: z
    .preprocess((val) => val === 'true' || val === true || val === '1', z.boolean())
    .default(false),
  DB_TRUST_SERVER_CERT: z
    .preprocess((val) => val === 'true' || val === true || val === '1', z.boolean())
    .default(true),

  // AWS — Secrets Manager + KMS
  // No access key/secret key — IAM Role on Tokyo server handles auth automatically.
  AWS_REGION: z.string().default('ap-northeast-1'),
  SECRET_NAME: z.string().default('custody-vault-master-seed'),
  MASTER_SEED_SECRET_NAME: z.string().default('custody-vault-master-seed'),
  KMS_KEY_ID: z.string().optional(),

  // RabbitMQ
  RABBITMQ_URL: z.string().default('amqp://guest:guest@localhost:5672'),
  RABBITMQ_EXCHANGE: z.string().default('custody.events'),
  RABBITMQ_WEBHOOK_QUEUE: z.string().default('custody.webhooks'),

  // HMAC
  HMAC_SECRET: z
    .string()
    .min(32, 'HMAC_SECRET must be at least 32 characters')
    .default('dev-only-secret-replace-in-production-min-64-chars-use-random-value-32charsmin'),

  // Webhooks
  WEBHOOK_AFRICACRYPTO_URL: z.string().url().optional(),
  WEBHOOK_MODE: z.enum(['native', 'fireblocks']).default('native'),
  WEBHOOK_JWS_PRIVATE_KEY_PATH: z.string().optional(),
  WEBHOOK_JWS_KEY_ID: z.string().default('vault-webhook-key-1'),
  WEBHOOK_MAX_RETRIES: z.coerce.number().int().positive().default(5),
  WEBHOOK_RETRY_DELAY_MS: z.coerce.number().int().positive().default(1000),

  // Admin Portal Login + Mandatory TOTP 2FA
  ADMIN_USERNAME: z.string().min(1).default('admin'),
  ADMIN_PASSWORD: z.string().min(1).optional(),
  ADMIN_TOTP_SECRET: z.string().min(16).optional(),
  PORTAL_USERNAME: z.string().min(1).optional(),
  PORTAL_PASSWORD: z.string().min(1).optional(),

  // RPC - EVM Primary
  ALCHEMY_ETH_RPC: z.string().default('https://ethereum-rpc.publicnode.com'),
  ALCHEMY_BSC_RPC: z.string().default('https://bsc-rpc.publicnode.com'),
  ALCHEMY_POLYGON_RPC: z.string().default('https://polygon-bor-rpc.publicnode.com'),
  ALCHEMY_AVAX_RPC: z.string().optional(),

  // RPC - EVM Failover (QuickNode)
  QUICKNODE_ETH_RPC: z.string().optional(),
  QUICKNODE_BSC_RPC: z.string().optional(),
  QUICKNODE_POLYGON_RPC: z.string().optional(),
  QUICKNODE_AVAX_RPC: z.string().optional(),

  // UTXO & other chains
  BITCOIN_RPC_URL: z.string().default('https://blockstream.info/api'),
  LITECOIN_RPC_URL: z.string().default('https://litecoinspace.org/api'),
  DOGECOIN_RPC_URL: z.string().default('https://api.blockcypher.com/v1/doge/main'),
  TRON_RPC_URL: z.string().default('https://api.trongrid.io'),
  TRON_API_KEY: z.string().optional(),
  SOLANA_RPC_URL: z.string().default('https://api.mainnet-beta.solana.com'),
  XRP_WS_URL: z.string().default('wss://xrplcluster.com'),

  // Sweep and Limits
  SWEEP_THRESHOLD_USD: z.coerce.number().positive().default(50),
  GAS_ALERT_THRESHOLD_ETH: z.string().default('0.05'),
  GAS_ALERT_THRESHOLD_BNB: z.string().default('0.1'),
  GAS_ALERT_THRESHOLD_TRX: z.string().default('100'),
  GAS_ALERT_THRESHOLD_SOL: z.string().default('0.5'),
  GAS_ALERT_THRESHOLD_POL: z.string().default('5'),
  GAS_ALERT_THRESHOLD_AVAX: z.string().default('0.5'),
  WITHDRAWAL_ALERT_THRESHOLD_USD: z.coerce.number().positive().default(10000),

  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: z.coerce.number().positive().default(60000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().positive().default(100),

  // Reconciliation
  RECONCILIATION_CRON: z.string().default('0 */6 * * *'),
});

export type Config = z.infer<typeof configSchema>;

/**
/**
 * Validates environment variables against the schema.
 */
function validateConfig(raw: Record<string, unknown>): Config {
  const result = configSchema.safeParse(raw);
  if (!result.success) {
    const errorMessages = result.error.errors
      .map((err) => `  - ${err.path.join('.')}: ${err.message}`)
      .join('\n');
    throw new Error(`[Config Error] Environment validation failed:\n${errorMessages}`);
  }
  return Object.freeze(result.data);
}

/**
 * Global frozen config instance.
 * All secrets (DB password, HMAC secret, etc.) come from environment variables
 * which are set directly on the Tokyo server or via AWS Secrets Manager
 * at deploy time. No Azure SDK calls needed here.
 */
let currentConfig: Config;

try {
  currentConfig = validateConfig(process.env);
} catch (initialError) {
  throw initialError;
}

/**
 * Re-validates and returns the current config.
 * Call this after dynamically updating process.env (e.g. in tests).
 */
export async function initializeConfig(): Promise<Config> {
  currentConfig = validateConfig(process.env);
  return currentConfig;
}

export function getConfig(): Config {
  if (!currentConfig || Object.keys(currentConfig).length === 0) {
    currentConfig = validateConfig(process.env);
  }
  return currentConfig;
}

export const config: Config = new Proxy({} as Config, {
  get(_target, prop: string | symbol) {
    const active = getConfig();
    return (active as unknown as Record<string | symbol, unknown>)[prop];
  },
});

export default config;
