// ============================================================
// src/kms/AwsSecretsClient.ts
// AWS Secrets Manager client — replaces AzureKeyVaultClient.
//
// Security model:
//   - No AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY in code.
//   - AWS SDK automatically picks up the IAM Role attached to
//     the Tokyo EC2 server (18.181.90.211) via instance metadata.
//   - Master seed is fetched once and cached in-process for 5 min.
//   - Seed is returned as a Buffer and must be wiped by caller.
// ============================================================

import {
  SecretsManagerClient,
  GetSecretValueCommand,
} from '@aws-sdk/client-secrets-manager';
import { logger } from '../utils/logger.js';
import { KmsError } from './KmsError.js';

export { KmsError };

interface CacheEntry {
  value: string;
  expiresAt: number;
}

export class AwsSecretsClient {
  private readonly client: SecretsManagerClient | null;
  private readonly cache = new Map<string, CacheEntry>();
  private readonly cacheTtlMs: number;
  private readonly masterSeedSecretName: string;
  private readonly isDev: boolean;

  constructor(options?: {
    region?: string;
    cacheTtlMs?: number;
    masterSeedSecretName?: string;
  }) {
    const region =
      options?.region ??
      process.env['AWS_REGION'] ??
      process.env['AWS_DEFAULT_REGION'] ??
      'ap-northeast-1';

    this.isDev =
      process.env['NODE_ENV'] === 'development' ||
      process.env['NODE_ENV'] === 'test';

    this.cacheTtlMs = options?.cacheTtlMs ?? 5 * 60 * 1000; // 5 minutes

    this.masterSeedSecretName =
      options?.masterSeedSecretName ??
      process.env['SECRET_NAME'] ??
      process.env['MASTER_SEED_SECRET_NAME'] ??
      'custody-vault-master-seed';

    if (this.isDev) {
      // In dev/test mode — no real AWS connection needed
      this.client = null;
      logger.info('[AwsSecretsClient] Running in dev/test mode — using mock seed');
    } else {
      // IAM Role on the Tokyo server provides credentials automatically.
      // No access key or secret key is set here — ever.
      this.client = new SecretsManagerClient({ region });
      logger.info('[AwsSecretsClient] Initialized with IAM Role auth', { region });
    }
  }

  /**
   * Retrieves a secret value from AWS Secrets Manager.
   * Uses an in-process TTL cache to avoid repeated API calls.
   * Access is logged for audit purposes — value is never logged.
   */
  public async getSecret(name: string): Promise<string> {
    const timestamp = new Date().toISOString();
    const cached = this.cache.get(name);
    const now = Date.now();

    if (cached && cached.expiresAt > now) {
      logger.info('[AwsSecretsClient] Secret read (cache hit)', {
        secretName: name,
        timestamp,
        cached: true,
      });
      return cached.value;
    }

    logger.info('[AwsSecretsClient] Secret read (remote fetch)', {
      secretName: name,
      timestamp,
      cached: false,
    });

    // Dev / test mode — return a deterministic dummy seed
    if (!this.client) {
      const devSeed =
        process.env['DEV_MASTER_SEED'] ??
        Buffer.alloc(32, 0x42).toString('hex');
      this.cache.set(name, { value: devSeed, expiresAt: now + this.cacheTtlMs });
      return devSeed;
    }

    try {
      const command = new GetSecretValueCommand({ SecretId: name });
      const response = await this.client.send(command);

      const value = response.SecretString;
      if (!value) {
        throw new KmsError(`Secret '${name}' exists but has an empty value`, {
          code: 'SECRET_EMPTY',
        });
      }

      this.cache.set(name, { value, expiresAt: now + this.cacheTtlMs });
      return value;
    } catch (err: unknown) {
      if (err instanceof KmsError) throw err;
      const message = err instanceof Error ? err.message : String(err);
      logger.error('[AwsSecretsClient] Failed to fetch secret', {
        secretName: name,
        timestamp,
        error: message,
      });
      throw new KmsError(
        `Error retrieving secret '${name}' from AWS Secrets Manager: ${message}`,
        { code: 'SECRET_FETCH_FAILED', cause: err },
      );
    }
  }

  /**
   * Fetches the master seed from AWS Secrets Manager and returns it as a Buffer.
   *
   * The secret value is a plain 64-char hex string (32 bytes).
   * Example: a3f8c2d1e9b74f6a2d8e1c9b3f7a4e2d8c1b6f9a3e7d2c8b4f1a9e6d3c7b2f8
   *
   * ⚠️  Caller MUST call seedBuffer.fill(0) immediately after use.
   */
  public async getMasterSeed(): Promise<Buffer> {
    try {
      const hexSeed = await this.getSecret(this.masterSeedSecretName);

      // Strip any accidental whitespace
      const cleaned = hexSeed.trim();

      // Validate: must be a 64-char hex string (32 bytes)
      if (!/^[0-9a-fA-F]{64}$/.test(cleaned)) {
        throw new KmsError(
          `Invalid master seed format. Expected 64-char hex string, got length ${cleaned.length}.`,
          { code: 'INVALID_MASTER_SEED_FORMAT' },
        );
      }

      const seedBuffer = Buffer.from(cleaned, 'hex');

      if (seedBuffer.length !== 32) {
        throw new KmsError(
          `Invalid master seed length (${seedBuffer.length} bytes). Expected 32 bytes.`,
          { code: 'INVALID_MASTER_SEED_LENGTH' },
        );
      }

      return seedBuffer;
    } catch (err: unknown) {
      if (err instanceof KmsError) throw err;
      throw new KmsError('Failed to fetch master seed from AWS Secrets Manager', {
        code: 'MASTER_SEED_FETCH_FAILED',
        cause: err,
      });
    }
  }

  /**
   * Clears the in-process secret cache.
   * Useful after a key rotation event.
   */
  public clearCache(): void {
    this.cache.clear();
    logger.info('[AwsSecretsClient] In-process secret cache cleared');
  }
}

// ── Singleton ──────────────────────────────────────────────────────────────
// Lazy-initialized so unit tests can load modules without needing AWS creds.

let _instance: AwsSecretsClient | null = null;

export const awsSecretsClient = new Proxy({} as AwsSecretsClient, {
  get(_target, prop, receiver) {
    if (!_instance) {
      _instance = new AwsSecretsClient();
    }
    const value = Reflect.get(_instance, prop, receiver);
    if (typeof value === 'function') {
      return value.bind(_instance);
    }
    return value;
  },
});

// Keep the old export name so Signer.ts import path change is minimal
export const akvClient = awsSecretsClient;
