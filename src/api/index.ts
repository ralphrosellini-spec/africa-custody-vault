// ============================================================
// src/api/index.ts — Main API router
// ============================================================

import { Router } from 'express';
import walletsRouter from './wallets.router';
import withdrawalsRouter from './withdrawals.router';
import depositsRouter from './deposits.router';
import adminRouter from './admin.router';
import balanceRouter from './balance.router';

const apiRouter = Router();

apiRouter.use('/wallets', walletsRouter);
apiRouter.use('/withdrawals', withdrawalsRouter);
apiRouter.use('/deposits', depositsRouter);
apiRouter.use('/admin', adminRouter);
apiRouter.use('/balance', balanceRouter);

export default apiRouter;
