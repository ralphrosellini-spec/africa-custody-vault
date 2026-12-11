process.env['DB_SERVER'] = 'mock';
process.env['NODE_ENV'] = 'test';

jest.mock('../../../src/kms/Signer', () => ({
  signAndBroadcast: jest.fn(async () => '0xtoken_tx_mock_123'),
}));

import { v4 as uuidv4 } from 'uuid';
import { SUPPORTED_NETWORKS, TOKEN_CONTRACTS, ASSET_DECIMALS, EVM_CHAIN_IDS } from '../../../src/utils/constants';
import { deriveUserDepositAddress } from '../../../src/kms/Deriver';
import { WithdrawalService } from '../../../src/services/WithdrawalService';
import { signAndBroadcast } from '../../../src/kms/Signer';
import { mockDb } from '../../../src/db/mockDb';
import { Asset, Network } from '../../../src/types';

describe('Multi-Asset (22 Currencies / 10 Networks) Support', () => {
  const withdrawalService = new WithdrawalService();

  it('includes AVAX in SUPPORTED_NETWORKS and EVM_CHAIN_IDS (43114)', async () => {
    expect(SUPPORTED_NETWORKS).toContain(Network.AVAX);
    expect(SUPPORTED_NETWORKS.length).toBe(10);
    expect(EVM_CHAIN_IDS[Network.AVAX]).toBe(43114);

    const seed = Buffer.alloc(64, 7);
    const avax = await deriveUserDepositAddress(seed, Network.AVAX, 0);
    const eth = await deriveUserDepositAddress(seed, Network.ETH, 0);
    expect(avax.address).toMatch(/^0x[0-9a-fA-F]{40}$/);
    expect(avax.address).toBe(eth.address); // Same EVM coin_type 60
  });

  it('defines verified contracts & exact decimals for all EVM/TRC20 tokens', () => {
    expect(TOKEN_CONTRACTS['ADA_BSC']?.decimals).toBe(18);
    expect(TOKEN_CONTRACTS['ALICE_BSC']?.decimals).toBe(6);
    expect(TOKEN_CONTRACTS['APE_BSC']?.decimals).toBe(18);
    expect(TOKEN_CONTRACTS['LINK_BSC']?.decimals).toBe(18);
    expect(TOKEN_CONTRACTS['SHIB_BSC']?.decimals).toBe(18);
    expect(TOKEN_CONTRACTS['USDC_BSC']?.decimals).toBe(18);
    expect(TOKEN_CONTRACTS['USDC_POLYGON']?.decimals).toBe(6);
    expect(TOKEN_CONTRACTS['USDT_POLYGON']?.decimals).toBe(6);
    expect(ASSET_DECIMALS['ALICE_BSC']).toBe(6);
  });

  it('encodes ERC20 transfer calldata and exact decimals for token withdrawals', async () => {
    const userId = uuidv4();
    const extId = `token-user-${Date.now()}`;
    mockDb.users.push({
      id: userId,
      external_user_id: extId,
      derivation_index: 901,
      created_at: new Date(),
      updated_at: new Date(),
    });
    mockDb.ledgerEvents.push({
      id: uuidv4(),
      user_id: userId,
      event_type: 'DEPOSIT_CONFIRMED',
      asset: 'ALICE_BSC',
      network: 'BSC',
      amount: '100',
      reference_id: uuidv4(),
      reference_type: 'deposit',
      created_at: new Date(),
    });

    (signAndBroadcast as jest.Mock).mockClear();
    const wd = await withdrawalService.createWithdrawal({
      externalUserId: extId,
      asset: Asset.ALICE_BSC,
      network: Network.BSC,
      destinationAddress: '0x1111111111111111111111111111111111111111',
      grossAmount: '10.5', // minus 0.5 fee = 10.0 ALICE_BSC (6 decimals -> 10_000_000n)
      requestorIp: '127.0.0.1',
      requestorApiKeyId: 'test-key',
    });

    expect(wd.status).toBe('BROADCASTING');
    expect(signAndBroadcast).toHaveBeenCalledWith(
      expect.objectContaining({
        network: Network.BSC,
        txParams: expect.objectContaining({
          toAddress: TOKEN_CONTRACTS['ALICE_BSC']?.contractAddress,
          amount: 10_000_000n,
          gasLimit: 100_000n,
          data: expect.stringMatching(/^0xa9059cbb/),
        }),
      }),
    );
  });

  it('rejects token withdrawal on wrong network', async () => {
    await expect(
      withdrawalService.createWithdrawal({
        externalUserId: 'any-user',
        asset: Asset.ADA_BSC,
        network: Network.ETH,
        destinationAddress: '0x1111111111111111111111111111111111111111',
        grossAmount: '5',
        requestorIp: '127.0.0.1',
        requestorApiKeyId: 'test-key',
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('supports pooled omnibus withdrawals with zero extra vault fee', async () => {
    (signAndBroadcast as jest.Mock).mockClear();
    const wd = await withdrawalService.createOmnibusWithdrawal({
      asset: Asset.USDC_BSC,
      network: Network.BSC,
      destinationAddress: '0x2222222222222222222222222222222222222222',
      grossAmount: '25.5',
      requestorIp: '127.0.0.1',
      requestorApiKeyId: 'cv_adm_test',
    });

    expect(wd.status).toBe('BROADCASTING');
    expect(wd.feeCharged).toBe('0');
    expect(wd.netAmountSent).toBe('25.5');
    expect(signAndBroadcast).toHaveBeenCalledWith(
      expect.objectContaining({
        derivationPath: "m/44'/60'/1'/0/0",
        network: Network.BSC,
        txParams: expect.objectContaining({
          toAddress: TOKEN_CONTRACTS['USDC_BSC']?.contractAddress,
          gasLimit: 100_000n,
        }),
      }),
    );
  });
});
