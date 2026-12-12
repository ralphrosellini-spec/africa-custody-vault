// ============================================================
// src/services/ReconciliationService.ts
// Compares internal ledger totals against on-chain balances.
// Any mismatch triggers an alert and emergency pause.
// ============================================================

import cron from 'node-cron';
import { getPool, sql } from '../db/connection';
import { getAdapter, getRegisteredNetworks } from '../chains/index';
import { logger } from '../utils/logger';
import { TABLES, NATIVE_ASSET, ASSET_DECIMALS } from '../utils/constants';
import { add, subtract, isGreaterThan, fromSmallestUnit } from '../utils/bigDecimal';
import { ReconciliationReport } from '../types/index';
import { WalletService } from './WalletService';

const walletService = new WalletService();

export class ReconciliationService {
  private cronJob: cron.ScheduledTask | null = null;

  async runReconciliation(): Promise<ReconciliationReport[]> {
    logger.info('[Reconciliation] Starting reconciliation run');
    const networks = getRegisteredNetworks();
    const reports: ReconciliationReport[] = [];

    for (const network of networks) {
      try {
        const asset = NATIVE_ASSET[network] ?? network;
        const report = await this.reconcileAsset(network, asset);
        reports.push(report);

        if (report.status === 'MISMATCH') {
          await this.handleMismatch(report);
        }
      } catch (err) {
        logger.error('[Reconciliation] Error reconciling network', {
          network,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    logger.info('[Reconciliation] Run complete', {
      total: reports.length,
      mismatches: reports.filter((r) => r.status === 'MISMATCH').length,
    });

    return reports;
  }

  private async reconcileAsset(network: string, asset: string): Promise<ReconciliationReport> {
    const pool = await getPool();

    // Internal ledger total = sum of all ledger events for this asset/network
    const ledgerResult = await pool.request()
      .input('asset', sql.NVarChar, asset)
      .input('network', sql.NVarChar, network)
      .query(`
        SELECT ISNULL(SUM(CAST(amount AS DECIMAL(28,18))), 0) as total
        FROM ${TABLES.LEDGER_EVENTS}
        WHERE asset = @asset AND network = @network
      `);

    const internalLedgerTotal = String(ledgerResult.recordset[0]?.total ?? '0');

    // On-chain omnibus balance
    let onChainOmnibusBalance = '0';
    try {
      const omnibusAddress = await walletService.getOmnibusAddress(network as Parameters<typeof walletService.getOmnibusAddress>[0]);
      const adapter = getAdapter(network);
      const rawBalance = await adapter.getBalance(omnibusAddress);
      const decimals = ASSET_DECIMALS[asset] ?? 18;
      onChainOmnibusBalance = fromSmallestUnit(rawBalance, decimals);
    } catch (err) {
      logger.warn('[Reconciliation] Could not fetch on-chain balance', { network, error: String(err) });
    }

    let onChainTotal = onChainOmnibusBalance;
    let discrepancy = subtract(internalLedgerTotal, onChainTotal);

    // If Omnibus alone looks short (e.g., confirmed user deposit < $50 waiting in user wallet before sweep),
    // include live user deposit wallet balances on that network before declaring a custody shortfall.
    if (isGreaterThan(discrepancy, '0')) {
      try {
        const walletRes = await pool.request()
          .input('network', sql.NVarChar, network)
          .query(`SELECT address FROM ${TABLES.WALLETS} WHERE network = @network AND is_active = 1`);
        const adapter = getAdapter(network);
        const decimals = ASSET_DECIMALS[asset] ?? 18;
        for (const row of walletRes.recordset as Array<{ address: string }>) {
          const bal = await adapter.getBalance(row.address);
          if (bal > 0n) {
            onChainTotal = add(onChainTotal, fromSmallestUnit(bal, decimals));
          }
        }
        discrepancy = subtract(internalLedgerTotal, onChainTotal);
      } catch (err) {
        logger.warn('[Reconciliation] Could not scan user wallets for deficit verification', {
          network,
          error: String(err),
        });
      }
    }

    // Only flag MISMATCH when internal ledger liabilities exceed actual on-chain custody reserves (shortfall).
    // Surplus gas/liquidity manually funded to Omnibus (discrepancy <= 0) is healthy.
    const status = isGreaterThan(discrepancy, '0') ? 'MISMATCH' : 'OK';

    return {
      runAt: new Date().toISOString(),
      network,
      asset,
      internalLedgerTotal,
      onChainOmnibusBalance: onChainTotal,
      discrepancy,
      status,
    };
  }

  private async handleMismatch(report: ReconciliationReport): Promise<void> {
    logger.error('[Reconciliation] BALANCE MISMATCH DETECTED', {
      network: report.network,
      asset: report.asset,
      internal: report.internalLedgerTotal,
      onChain: report.onChainOmnibusBalance,
      discrepancy: report.discrepancy,
    });

    // Trigger emergency pause
    const pool = await getPool();
    await pool.request()
      .input('value', sql.NVarChar, 'true')
      .input('reason', sql.NVarChar, `Auto-paused: reconciliation mismatch on ${report.network}/${report.asset}`)
      .query(`
        UPDATE ${TABLES.CONFIG}
        SET [value] = @value,
            description = @reason,
            updated_at = SYSDATETIMEOFFSET(),
            updated_by = 'reconciliation-service'
        WHERE [key] = 'emergency_pause'
      `);

    logger.error('[Reconciliation] EMERGENCY PAUSE ACTIVATED — investigate immediately');
  }

  startSchedule(): void {
    const cronExpr = process.env['RECONCILIATION_CRON'] ?? '0 */6 * * *';

    this.cronJob = cron.schedule(cronExpr, () => {
      void this.runReconciliation();
    });

    logger.info('[Reconciliation] Scheduled', { cron: cronExpr });
  }

  stopSchedule(): void {
    this.cronJob?.stop();
    this.cronJob = null;
  }
}
