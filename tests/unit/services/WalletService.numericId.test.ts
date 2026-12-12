process.env['DB_SERVER'] = 'mock';
process.env['NODE_ENV'] = 'test';

// Hoist Jest mocks to prevent ESM / @solana loading issues
jest.mock('../../../src/chains/index', () => ({
  getAdapter: jest.fn(),
  adapters: new Map(),
  initializeAdapters: jest.fn(() => new Map()),
}));

jest.mock('../../../src/kms/Signer', () => ({
  signAndBroadcast: jest.fn(async () => '0xmockhash'),
}));

jest.mock('../../../src/kms/AzureKeyVaultClient', () => ({
  akvClient: {
    getMasterSeed: jest.fn(async () => Buffer.alloc(64, 'a')),
    getSecret: jest.fn(async () => 'mock-secret'),
  },
}));

import { v4 as uuidv4 } from 'uuid';
import { WalletService } from '../../../src/services/WalletService';
import { DepositService } from '../../../src/services/DepositService';
import { WithdrawalService } from '../../../src/services/WithdrawalService';
import { mockDb } from '../../../src/db/mockDb';
import { Network, Asset } from '../../../src/types';
import { toNumericVaultId, parseNumericVaultIndex, NUMERIC_VAULT_ID_OFFSET } from '../../../src/utils/constants';

describe('Numeric Fireblocks-compatible Vault ID mapping', () => {
  const walletService = new WalletService();
  const depositService = new DepositService();
  const withdrawalService = new WithdrawalService();

  it('converts derivation_index <-> numeric vaultId consistently', () => {
    expect(NUMERIC_VAULT_ID_OFFSET).toBe(10000);
    expect(toNumericVaultId(0)).toBe('10000');
    expect(toNumericVaultId(7)).toBe('10007');
    expect(parseNumericVaultIndex('10007')).toBe(7);
    expect(parseNumericVaultIndex('10000')).toBe(0);
    expect(parseNumericVaultIndex('9999')).toBeNull();
    expect(parseNumericVaultIndex('_AFC24423')).toBeNull();
  });

  it('resolves both numeric vaultId and string externalUserId to the same user across services', async () => {
    const userId = uuidv4();
    const walletId = uuidv4();
    const derivIdx = 42;
    const extId = `_AFC_NUM_${Date.now()}`;
    const expectedVaultId = toNumericVaultId(derivIdx);

    mockDb.users.push({
      id: userId,
      external_user_id: extId,
      derivation_index: derivIdx,
      created_at: new Date(),
      updated_at: new Date(),
    });

    mockDb.wallets.push({
      id: walletId,
      user_id: userId,
      network: Network.BSC,
      asset: Asset.BNB,
      address: '0x466B91A36bA58dDc6AA7559e8E90A52389b1770A',
      derivation_path: `m/44'/60'/0'/0/${derivIdx}`,
      is_active: 1,
      created_at: new Date(),
    });

    mockDb.ledgerEvents.push({
      id: uuidv4(),
      user_id: userId,
      event_type: 'DEPOSIT_CONFIRMED',
      asset: Asset.USDT_BEP20,
      network: Network.BSC,
      amount: '5.5',
      reference_id: uuidv4(),
      reference_type: 'deposit',
      created_at: new Date(),
    });

    // 1. WalletService lookups work with BOTH numeric vaultId and string externalUserId
    const byNum = await walletService.getUserWallets(expectedVaultId);
    const byStr = await walletService.getUserWallets(extId);
    expect(byNum).toHaveLength(1);
    expect(byNum[0]?.vaultId).toBe(expectedVaultId);
    expect(byNum[0]?.externalUserId).toBe(extId);
    expect(byNum[0]?.address).toBe(byStr[0]?.address);

    const singleByNum = await walletService.getUserWalletForNetwork(expectedVaultId, Network.BSC);
    expect(singleByNum?.vaultId).toBe(expectedVaultId);
    expect(singleByNum?.externalUserId).toBe(extId);

    // 2. Calling createUserWallets with numeric vaultId reuses the existing user instead of inserting a duplicate
    const usersBefore = mockDb.users.length;
    const idempotentWallets = await walletService.createUserWallets(expectedVaultId, [Network.BSC]);
    expect(mockDb.users.length).toBe(usersBefore);
    expect(idempotentWallets[0]?.vaultId).toBe(expectedVaultId);
    expect(idempotentWallets[0]?.externalUserId).toBe(extId);

    // 3. WithdrawalService balance & DepositService deposits resolve via numeric vaultId
    const balByNum = await withdrawalService.getUserBalance(expectedVaultId, Asset.USDT_BEP20, Network.BSC);
    expect(balByNum[0]?.availableBalance).toBe('5.5');

    const depositsByNum = await depositService.getUserDeposits(expectedVaultId);
    expect(Array.isArray(depositsByNum)).toBe(true);
  });
});
