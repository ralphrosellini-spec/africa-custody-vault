// ============================================================
// src/events/FireblocksWebhook.ts
// Fireblocks-compatible webhook payload mapping & RS256 detached JWS signing.
// Allows Custody Vault to deliver directly to /fireblocks/webhook endpoints.
// ============================================================

import { sign as cryptoSign } from 'crypto';
import { readFileSync } from 'fs';
import { EventType } from '../types/index';
import { CustodyVaultEvent } from './EventTypes';
import { logger } from '../utils/logger';

const FIREBLOCKS_ASSET_ID_MAP: Record<string, string> = {
  BTC: 'BTC',
  ETH: 'ETH',
  LTC: 'LTC',
  DOGE: 'DOGE',
  TRX: 'TRX',
  SOL: 'SOL',
  XRP: 'XRP',
  AVAX: 'AVAX',
  BNB: 'BNB_BSC',
  BNB_BSC: 'BNB_BSC',
  POL: 'MATIC_POLYGON',
  MATIC: 'MATIC_POLYGON',
  MATIC_POLYGON: 'MATIC_POLYGON',
  USDT_ERC20: 'USDT_ERC20',
  USDT_BEP20: 'USDT_BSC',
  USDT_BSC: 'USDT_BSC',
  USDT_TRC20: 'USDT_TRX',
  USDT_TRX: 'USDT_TRX',
  USDT_POLYGON: 'USDT_POLYGON',
  USDC_ERC20: 'USDC',
  USDC: 'USDC',
  USDC_BSC: 'USDC_BSC',
  USDC_POLYGON: 'USDC_POLYGON',
  ADA_BSC: 'ADA_BSC',
  ALICE_BSC: 'ALICE_BSC',
  APE_BSC: 'APE_BSC',
  LINK_BSC: 'LINK_BSC',
  SHIB_BSC: 'SHIB_BSC',
};

let cachedPrivateKeyPath: string | undefined;
let cachedPrivateKeyPem: string | null = null;

export function mapToFireblocksAssetId(asset: string, network?: string): string {
  const upperAsset = asset.toUpperCase();
  if (FIREBLOCKS_ASSET_ID_MAP[upperAsset]) {
    return FIREBLOCKS_ASSET_ID_MAP[upperAsset]!;
  }
  if (network) {
    const combined = `${upperAsset}_${network.toUpperCase()}`;
    if (FIREBLOCKS_ASSET_ID_MAP[combined]) {
      return FIREBLOCKS_ASSET_ID_MAP[combined]!;
    }
  }
  return upperAsset;
}

export function loadJwsPrivateKey(keyPath?: string): string | null {
  if (!keyPath) return null;
  if (cachedPrivateKeyPath === keyPath && cachedPrivateKeyPem) {
    return cachedPrivateKeyPem;
  }
  try {
    const pem = readFileSync(keyPath, 'utf8');
    cachedPrivateKeyPath = keyPath;
    cachedPrivateKeyPem = pem;
    return pem;
  } catch (err) {
    logger.warn('[FireblocksWebhook] Failed to read JWS private key file', {
      keyPath,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

/**
 * Create a Fireblocks-style detached RS256 JWS signature: `<base64urlHeader>..<base64urlSignature>`.
 * Matches `compactVerify(`${header}.${base64url(rawBody)}.${sig}`, JWKS)` in client's Node server.
 */
export function signFireblocksDetachedJws(
  rawBody: string,
  privateKeyPem: string,
  keyId = 'vault-webhook-key-1',
): string {
  const headerB64 = Buffer.from(
    JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: keyId }),
    'utf8',
  ).toString('base64url');
  const payloadB64 = Buffer.from(rawBody, 'utf8').toString('base64url');
  const signingInput = `${headerB64}.${payloadB64}`;
  const sigB64 = cryptoSign('RSA-SHA256', Buffer.from(signingInput, 'utf8'), privateKeyPem).toString('base64url');
  return `${headerB64}..${sigB64}`;
}

export function buildFireblocksWebhookPayload(envelope: CustodyVaultEvent): Record<string, unknown> {
  const d = (envelope.data ?? {}) as Record<string, unknown>;
  const asset = String(d['asset'] ?? '');
  const network = d['network'] ? String(d['network']) : undefined;
  const assetId = mapToFireblocksAssetId(asset, network);

  if (envelope.eventType === EventType.DEPOSIT_CONFIRMED) {
    const userId = String(d['userId'] ?? d['externalUserId'] ?? '');
    const vaultId = String(d['vaultId'] ?? userId);
    return {
      eventType: 'transaction.status.updated',
      data: {
        id: String(d['depositId'] ?? envelope.eventId),
        assetId,
        amount: String(d['amount'] ?? '0'),
        status: 'COMPLETED',
        subStatus: 'CONFIRMED',
        txHash: String(d['txHash'] ?? ''),
        blockInfo: { blockHash: d['blockHash'] ? String(d['blockHash']) : null },
        source: { type: 'UNKNOWN', id: '', name: '' },
        destination: { type: 'VAULT_ACCOUNT', id: vaultId, name: userId },
      },
    };
  }

  if (envelope.eventType === EventType.WITHDRAWAL_COMPLETED) {
    const userId = String(d['externalUserId'] ?? d['userId'] ?? '');
    const vaultId = String(d['vaultId'] ?? userId);
    const destAddr = String(d['destinationAddress'] ?? '');
    return {
      eventType: 'transaction.status.updated',
      data: {
        id: String(d['withdrawalId'] ?? envelope.eventId),
        assetId,
        amount: String(d['netAmountSent'] ?? d['amount'] ?? '0'),
        status: 'COMPLETED',
        subStatus: 'CONFIRMED',
        txHash: String(d['txHash'] ?? ''),
        blockInfo: { blockHash: d['blockHash'] ? String(d['blockHash']) : null },
        source: { type: 'VAULT_ACCOUNT', id: vaultId, name: userId },
        destination: { type: 'ONE_TIME_ADDRESS', id: '', name: destAddr },
      },
    };
  }

  if (envelope.eventType === EventType.WITHDRAWAL_FAILED) {
    const userId = String(d['externalUserId'] ?? d['userId'] ?? '');
    const vaultId = String(d['vaultId'] ?? userId);
    const destAddr = String(d['destinationAddress'] ?? '');
    return {
      eventType: 'transaction.status.updated',
      data: {
        id: String(d['withdrawalId'] ?? envelope.eventId),
        assetId,
        amount: String(d['grossAmount'] ?? d['amount'] ?? '0'),
        status: 'FAILED',
        subStatus: String(d['reason'] ?? 'FAILED'),
        txHash: null,
        blockInfo: { blockHash: null },
        source: { type: 'VAULT_ACCOUNT', id: vaultId, name: userId },
        destination: { type: 'ONE_TIME_ADDRESS', id: '', name: destAddr },
      },
    };
  }

  // Non-deposit/withdrawal custody events are safely signed and ignored by /fireblocks/webhook (HTTP 200)
  return {
    eventType: `custody.${envelope.eventType.toLowerCase()}`,
    data: envelope.data,
  };
}
