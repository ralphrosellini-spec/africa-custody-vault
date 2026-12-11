// ============================================================
// src/api/admin.router.ts
// ============================================================

import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { adminKeyAuth } from './middleware/auth';
import { adminRateLimit } from './middleware/rateLimit';
import { validate, sweepSchema, feeSweepSchema, emergencyPauseSchema, omnibusWithdrawalSchema } from './middleware/validate';
import { asyncHandler } from './middleware/errorHandler';
import { SweepService } from '../services/SweepService';
import { WithdrawalService } from '../services/WithdrawalService';
import { ReconciliationService } from '../services/ReconciliationService';
import { DepositListenerManager } from '../listeners/DepositListenerManager';
import { GasMonitor } from '../listeners/GasMonitor';
import { getPool, sql } from '../db/connection';
import { TABLES } from '../utils/constants';
import { Network, Asset } from '../types/index';

const router = Router();
const sweepService = new SweepService();
const withdrawalService = new WithdrawalService();
const reconciliationService = new ReconciliationService();
const listenerManager = new DepositListenerManager();
const gasMonitor = new GasMonitor();

/** POST /api/v1/admin/omnibus-withdrawal — pooled omnibus payout for integrated exchange backend */
router.post(
  '/omnibus-withdrawal',
  adminRateLimit,
  adminKeyAuth,
  validate(omnibusWithdrawalSchema),
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const body = req.body as {
      asset: Asset;
      network: Network;
      destinationAddress: string;
      grossAmount: string;
    };
    const withdrawal = await withdrawalService.createOmnibusWithdrawal({
      asset: body.asset,
      network: body.network,
      destinationAddress: body.destinationAddress,
      grossAmount: body.grossAmount,
      requestorIp: req.callerIp,
      requestorApiKeyId: req.apiKeyId,
    });
    res.status(202).json({ success: true, data: withdrawal, requestId: uuidv4() });
  }),
);

/** POST /api/v1/admin/sweep — manually trigger user vault sweep */
router.post(
  '/sweep',
  adminRateLimit,
  adminKeyAuth,
  validate(sweepSchema),
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { externalUserId, network } = req.body as { externalUserId: string; network: Network };
    const txHash = await sweepService.triggerSweep(externalUserId, network);
    res.json({ success: true, data: { txHash }, requestId: uuidv4() });
  }),
);

/** POST /api/v1/admin/fee-sweep — sweep fees omnibus -> revenue vault */
router.post(
  '/fee-sweep',
  adminRateLimit,
  adminKeyAuth,
  validate(feeSweepSchema),
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { asset, network } = req.body as { asset: Asset; network: Network };
    const txHash = await sweepService.triggerFeeSweep(asset, network);
    res.json({ success: true, data: { txHash }, requestId: uuidv4() });
  }),
);

/** GET /api/v1/admin/health — system health check */
router.get(
  '/health',
  adminRateLimit,
  adminKeyAuth,
  asyncHandler(async (_req: Request, res: Response): Promise<void> => {
    const [listenerHealth, gasBalances] = await Promise.all([
      Promise.resolve(listenerManager.getHealthStatus()),
      gasMonitor.getBalances(),
    ]);

    res.json({
      success: true,
      data: {
        status: 'ok',
        listeners: listenerHealth,
        gasBalances,
        timestamp: new Date().toISOString(),
      },
      requestId: uuidv4(),
    });
  }),
);

/** POST /api/v1/admin/emergency-pause — halt all outgoing transactions */
router.post(
  '/emergency-pause',
  adminRateLimit,
  adminKeyAuth,
  validate(emergencyPauseSchema),
  asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { paused, reason } = req.body as { paused: boolean; reason: string };
    const pool = await getPool();

    await pool.request()
      .input('value', sql.NVarChar, String(paused))
      .input('reason', sql.NVarChar, reason)
      .input('updated_by', sql.NVarChar, req.apiKeyId)
      .query(`
        UPDATE ${TABLES.CONFIG}
        SET [value] = @value,
            description = @reason,
            updated_at = SYSDATETIMEOFFSET(),
            updated_by = @updated_by
        WHERE [key] = 'emergency_pause'
      `);

    res.json({
      success: true,
      data: { emergencyPause: paused, reason },
      requestId: uuidv4(),
    });
  }),
);

/** GET /api/v1/admin/reconciliation — trigger manual reconciliation */
router.get(
  '/reconciliation',
  adminRateLimit,
  adminKeyAuth,
  asyncHandler(async (_req: Request, res: Response): Promise<void> => {
    const report = await reconciliationService.runReconciliation();
    res.json({ success: true, data: report, requestId: uuidv4() });
  }),
);

export default router;
