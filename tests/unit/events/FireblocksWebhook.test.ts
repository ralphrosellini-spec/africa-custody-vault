import { generateKeyPairSync, verify as cryptoVerify, createPublicKey } from 'crypto';
import {
  mapToFireblocksAssetId,
  signFireblocksDetachedJws,
  buildFireblocksWebhookPayload,
} from '../../../src/events/FireblocksWebhook';
import { EventType } from '../../../src/types';

describe('FireblocksWebhook helper', () => {
  it('maps Vault assets to exact client Fireblocks assetIds', () => {
    expect(mapToFireblocksAssetId('ETH')).toBe('ETH');
    expect(mapToFireblocksAssetId('BNB')).toBe('BNB_BSC');
    expect(mapToFireblocksAssetId('POL')).toBe('MATIC_POLYGON');
    expect(mapToFireblocksAssetId('USDT_BEP20')).toBe('USDT_BSC');
    expect(mapToFireblocksAssetId('USDT_TRC20')).toBe('USDT_TRX');
    expect(mapToFireblocksAssetId('USDC_ERC20')).toBe('USDC');
  });

  it('signs valid RS256 detached JWS compatible with compactVerify reconstruction', () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const pubJwk = publicKey.export({ format: 'jwk' });

    const payload = buildFireblocksWebhookPayload({
      eventId: 'evt-1',
      eventType: EventType.DEPOSIT_CONFIRMED,
      timestamp: '2026-12-10T10:00:00.000Z',
      signature: 'sha256=abc',
      data: {
        depositId: 'dep-123',
        userId: 'user-99',
        asset: 'USDT_BEP20',
        network: 'BSC',
        amount: '10.5',
        txHash: '0xtxhash',
      },
    });

    expect(payload['eventType']).toBe('transaction.status.updated');
    expect((payload['data'] as Record<string, unknown>)['assetId']).toBe('USDT_BSC');
    expect((payload['data'] as Record<string, unknown>)['destination']).toEqual({
      type: 'VAULT_ACCOUNT',
      id: 'user-99',
      name: 'user-99',
    });

    const rawBody = JSON.stringify(payload);
    const detached = signFireblocksDetachedJws(rawBody, privPem, 'vault-webhook-key-1');
    const [header, empty, sig] = detached.split('.');
    expect(empty).toBe('');
    expect(header).toBeTruthy();
    expect(sig).toBeTruthy();

    // Verify exactly the way client's verifyFireblocksSignature reconstructs fullJws
    const payloadB64 = Buffer.from(rawBody, 'utf8').toString('base64url');
    const signingInput = `${header}.${payloadB64}`;
    const verified = cryptoVerify(
      'RSA-SHA256',
      Buffer.from(signingInput, 'utf8'),
      createPublicKey({ key: pubJwk, format: 'jwk' }),
      Buffer.from(sig!, 'base64url'),
    );
    expect(verified).toBe(true);
  });

  it('uses numeric vaultId as id and preserves externalUserId as name when vaultId is present', () => {
    const depPayload = buildFireblocksWebhookPayload({
      eventId: 'evt-num-1',
      eventType: EventType.DEPOSIT_CONFIRMED,
      timestamp: '2026-12-12T10:00:00.000Z',
      signature: 'sha256=abc',
      data: {
        depositId: 'dep-777',
        userId: '_AFC24423',
        vaultId: '10007',
        asset: 'USDT_BEP20',
        network: 'BSC',
        amount: '2.5',
        txHash: '0xtx777',
      },
    });
    expect((depPayload['data'] as Record<string, unknown>)['destination']).toEqual({
      type: 'VAULT_ACCOUNT',
      id: '10007',
      name: '_AFC24423',
    });

    const wdPayload = buildFireblocksWebhookPayload({
      eventId: 'evt-num-2',
      eventType: EventType.WITHDRAWAL_COMPLETED,
      timestamp: '2026-12-12T10:05:00.000Z',
      signature: 'sha256=def',
      data: {
        withdrawalId: 'wd-888',
        externalUserId: '_AFC24423',
        vaultId: '10007',
        asset: 'USDT_BEP20',
        network: 'BSC',
        netAmountSent: '2',
        destinationAddress: '0xdest',
        txHash: '0xwd888',
      },
    });
    expect((wdPayload['data'] as Record<string, unknown>)['source']).toEqual({
      type: 'VAULT_ACCOUNT',
      id: '10007',
      name: '_AFC24423',
    });
  });
});
