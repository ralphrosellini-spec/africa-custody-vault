import { DepositScanner } from '../../../src/listeners/DepositScanner';
import { DepositService } from '../../../src/services/DepositService';
import { WalletService } from '../../../src/services/WalletService';
import { Asset, Network } from '../../../src/types/index';
import * as dbConn from '../../../src/db/connection';
import { config } from '../../../src/utils/config';

describe('DepositScanner', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('records whitelisted USDT_BEP20 transfers and ignores spoof tokens and Gas Station top-ups', async () => {
    (config as unknown as { ALCHEMY_BSC_RPC?: string }).ALCHEMY_BSC_RPC = 'https://bnb-mainnet.g.alchemy.com/v2/test';

    const fakePool = {
      constructor: { name: 'RealPool' },
      request: () => ({
        input: () => fakePool.request(),
        query: async () => ({
          recordset: [
            {
              walletId: 'wallet-1',
              address: '0x466B91A36bA58dDc6AA7559e8E90A52389b1770A',
              externalUserId: '_AFC24423',
            },
          ],
        }),
      }),
    };

    jest.spyOn(dbConn, 'getPool').mockResolvedValue(fakePool as never);

    const recordDetectedDeposit = jest.fn().mockResolvedValue(undefined);
    const mockDepositService = { recordDetectedDeposit } as unknown as DepositService;
    const mockWalletService = {
      getGasStationAddress: jest.fn().mockResolvedValue('0xdC5f0ae5Eddb4156CA9d22F9dCa6C5AA74f784Bf'),
    } as unknown as WalletService;

    const mockFetch = jest.fn().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String((init as RequestInit)?.body ?? '{}')) as { method: string };
      if (body.method === 'eth_blockNumber') {
        return {
          ok: true,
          json: async () => ({ jsonrpc: '2.0', id: 1, result: '0x8471c00' }),
        };
      }
      if (body.method === 'alchemy_getAssetTransfers') {
        return {
          ok: true,
          json: async () => ({
            jsonrpc: '2.0',
            id: 1,
            result: {
              transfers: [
                // 1. Real USDT_BEP20 (2.0 USDT) -> MUST record
                {
                  hash: '0x2155d8db472a15feb592a064f54898af7744e0e34d565906d8afeee16ba8aa91',
                  from: '0x91fbe04762b04ab893f3c2439f7485f10f2d5dfb',
                  category: 'erc20',
                  value: 2,
                  rawContract: {
                    value: '0x1bc16d674ec80000',
                    address: '0x55d398326f99059ff775485246999027b3197955',
                  },
                },
                // 2. Spoof Unicode USDT scam token -> MUST IGNORE
                {
                  hash: '0x24c30a0ea6df5ddbba731cab147edc4f44ec56ace0baa66561e687b53248a433',
                  from: '0x91fb5f444ba76f8e7408712b067cadff425d5dfb',
                  category: 'erc20',
                  value: 2,
                  rawContract: {
                    value: '0x1bc16d674ec80000',
                    address: '0x656bb4db69dca5eccccf2c038948cb75e5042802',
                  },
                },
                // 3. Gas station native BNB funding -> MUST IGNORE
                {
                  hash: '0xgastopup00000000000000000000000000000000000000000000000000000001',
                  from: '0xdC5f0ae5Eddb4156CA9d22F9dCa6C5AA74f784Bf',
                  category: 'external',
                  value: 0.005,
                  rawContract: {
                    value: '0x11c37937e08000',
                  },
                },
              ],
            },
          }),
        };
      }
      throw new Error(`Unexpected RPC method: ${body.method}`);
    });

    global.fetch = mockFetch as unknown as typeof fetch;

    const scanner = new DepositScanner(Network.BSC, mockDepositService, mockWalletService);
    const firstCount = await scanner.scan();
    const secondCount = await scanner.scan();

    expect(firstCount).toBe(1);
    expect(secondCount).toBe(0);
    expect(recordDetectedDeposit).toHaveBeenCalledTimes(1);
    expect(recordDetectedDeposit).toHaveBeenCalledWith({
      walletId: 'wallet-1',
      txHash: '0x2155d8db472a15feb592a064f54898af7744e0e34d565906d8afeee16ba8aa91',
      asset: Asset.USDT_BEP20,
      network: Network.BSC,
      amount: '2',
    });
  });
});
