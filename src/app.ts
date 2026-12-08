// ============================================================
// src/app.ts — Express application setup
// ============================================================

import express, { Request, Response, NextFunction } from 'express';
import { createHmac, timingSafeEqual } from 'crypto';
import helmet from 'helmet';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import apiRouter from './api/index';
import { errorHandler, notFoundHandler } from './api/middleware/errorHandler';
import { API_PREFIX, REQUIRED_CONFIRMATIONS } from './utils/constants';
import { config } from './utils/config';
import { logger } from './utils/logger';
import { getDashboardHtml } from './views/dashboard';
import { WalletService } from './services/WalletService';
import { DepositService } from './services/DepositService';
import { SweepService } from './services/SweepService';
import { ReconciliationService } from './services/ReconciliationService';
import { WithdrawalService } from './services/WithdrawalService';
import { eventEmitter } from './events/EventEmitter';
import { Network, Asset } from './types/index';

interface ReceivedTestWebhook {
  eventId: string;
  eventType: string;
  timestamp: string;
  signatureValid: boolean;
  receivedAt: string;
  data: unknown;
}

const MAX_TEST_WEBHOOKS = 50;

function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Optional HTTP Basic Auth middleware for the web portal and demo routes.
 * Active only when PORTAL_PASSWORD is set in environment variables.
 */
function portalAuth(req: Request, res: Response, next: NextFunction): void {
  const expectedPass = config.PORTAL_PASSWORD;
  if (!expectedPass) {
    next();
    return;
  }

  const expectedUser = config.PORTAL_USERNAME ?? 'admin';
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Basic ')) {
    res.setHeader('WWW-Authenticate', 'Basic realm="AfricaCrypto Custody Vault"');
    res.status(401).json({ success: false, error: 'Authentication required' });
    return;
  }

  const decoded = Buffer.from(authHeader.slice(6), 'base64').toString('utf8');
  const colonIdx = decoded.indexOf(':');
  const user = colonIdx >= 0 ? decoded.slice(0, colonIdx) : '';
  const pass = colonIdx >= 0 ? decoded.slice(colonIdx + 1) : '';

  if (!safeEqualString(user, expectedUser) || !safeEqualString(pass, expectedPass)) {
    res.setHeader('WWW-Authenticate', 'Basic realm="AfricaCrypto Custody Vault"');
    res.status(401).json({ success: false, error: 'Invalid credentials' });
    return;
  }

  next();
}

export function createApp(): express.Application {
  const app = express();

  // ---- Security headers ----
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:'],
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    hsts: { maxAge: 31536000, includeSubDomains: true },
    noSniff: true,
    referrerPolicy: { policy: 'no-referrer' },
    xPoweredBy: false,
  }));

  // ---- CORS — only allowed origins in production ----
  const allowedOrigins = process.env['CORS_ORIGINS']?.split(',') ?? [];
  app.use(cors({
    origin: process.env['NODE_ENV'] === 'production'
      ? allowedOrigins
      : true,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type', 'X-Api-Key', 'X-Timestamp', 'X-Signature'],
    credentials: false,
  }));

  // ---- Body parsing — capture raw body for HMAC verification ----
  app.use(express.json({
    limit: '1mb',
    verify: (req: Request & { rawBody?: string }, _res, buf) => {
      req.rawBody = buf.toString('utf8');
    },
  }));

  // ---- Request logging ----
  app.use((req: Request, _res, next) => {
    logger.info('[HTTP] Incoming request', {
      method: req.method,
      path: req.path,
      ip: req.ip,
    });
    next();
  });

  // ---- Interactive Portal Dashboard for Manager / Evaluator ----
  app.get('/', portalAuth, (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(getDashboardHtml());
  });

  // ---- Demo endpoint for live interactive address derivation ----
  const demoWalletService = new WalletService();
  const demoDepositService = new DepositService();
  const demoSweepService = new SweepService();
  const demoReconciliationService = new ReconciliationService();
  const demoWithdrawalService = new WithdrawalService();
  const receivedTestWebhooks: ReceivedTestWebhook[] = [];

  app.post('/demo/derive', portalAuth, async (req: Request, res: Response) => {
    try {
      const extId = (req.body?.externalUserId as string) || 'manager-demo';
      const wallets = await demoWalletService.createUserWallets(extId);
      res.json({ success: true, data: wallets });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  // ---- Demo endpoint for deposit & auto-sweep simulation ----
  app.post('/demo/deposit', portalAuth, async (req: Request, res: Response) => {
    try {
      const extId = (req.body?.externalUserId as string) || 'manager-demo';
      const network = (req.body?.network as Network) || Network.ETH;
      const asset = (req.body?.asset as Asset) || (network as unknown as Asset);
      const amount = (req.body?.amount as string) || '100.00';

      let wallet = await demoWalletService.getUserWalletForNetwork(extId, network);
      if (!wallet) {
        await demoWalletService.createUserWallets(extId);
        wallet = await demoWalletService.getUserWalletForNetwork(extId, network);
      }

      if (!wallet) throw new Error('Could not derive wallet for user');

      const txHash = `0xdep_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
      await demoDepositService.recordDetectedDeposit({
        walletId: wallet.id,
        txHash,
        asset,
        network,
        amount,
      });

      const requiredConfs = REQUIRED_CONFIRMATIONS[network] ?? 12;
      await demoDepositService.updateConfirmations(txHash, requiredConfs, network);
      await demoSweepService.checkAndSweep(wallet.id, network);

      const deposit = await demoDepositService.getTransactionByHash(txHash);
      const transfers = await demoSweepService.getInternalTransfers();
      const events = eventEmitter.getRecentEvents();

      res.json({
        success: true,
        data: {
          deposit,
          walletAddress: wallet.address,
          requiredConfirmations: requiredConfs,
          recentEvents: events.slice(0, 5),
          sweeps: transfers.slice(0, 5),
        },
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  // ---- Demo endpoint for recent custody events ----
  app.get('/demo/events', portalAuth, (_req: Request, res: Response) => {
    res.json({
      success: true,
      events: eventEmitter.getRecentEvents(),
    });
  });

  // ---- Demo endpoint for withdrawal simulation ----
  app.post('/demo/withdrawal', portalAuth, async (req: Request, res: Response) => {
    try {
      const extId = (req.body?.externalUserId as string) || 'manager-demo';
      const asset = (req.body?.asset as Asset) || Asset.ETH;
      const network = (req.body?.network as Network) || Network.ETH;
      const grossAmount = (req.body?.grossAmount as string) || '10';
      const destinationAddress = (req.body?.destinationAddress as string) || '0xDemo000000000000000000000000000000000001';

      // Ensure user has a wallet so balance ledger can be seeded
      let wallet = await demoWalletService.getUserWalletForNetwork(extId, network);
      if (!wallet) {
        await demoWalletService.createUserWallets(extId);
        wallet = await demoWalletService.getUserWalletForNetwork(extId, network);
      }

      const result = await demoWithdrawalService.createWithdrawal({
        externalUserId: extId,
        asset,
        network,
        destinationAddress,
        grossAmount,
        requestorIp: req.ip ?? '127.0.0.1',
        requestorApiKeyId: 'demo-api-key',
      });

      res.json({ success: true, data: result });
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode ?? 500;
      res.status(status).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  // ---- Demo endpoint for balance query ----
  app.get('/demo/balance', portalAuth, async (req: Request, res: Response) => {
    try {
      const extId = (req.query?.externalUserId as string) || 'manager-demo';
      const balances = await demoWithdrawalService.getUserBalance(extId);
      const withdrawals = await demoWithdrawalService.getWithdrawalsByUser(extId);
      res.json({ success: true, data: { balances, recentWithdrawals: withdrawals.slice(0, 10) } });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  // ---- Demo endpoint for reconciliation (Phase 4) ----
  app.get('/demo/reconciliation', portalAuth, async (_req: Request, res: Response) => {
    try {
      const report = await demoReconciliationService.runReconciliation();
      res.json({ success: true, data: report });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  // ---- Built-in Test Webhook Receiver (used until client supplies their endpoint) ----
  app.post('/webhook/test-receiver', (req: Request, res: Response) => {
    const signatureHeader = String(req.headers['x-vault-signature'] ?? '');
    const body = req.body as {
      eventId?: string;
      eventType?: string;
      timestamp?: string;
      data?: unknown;
    };

    const eventId = String(body?.eventId ?? req.headers['x-vault-event-id'] ?? '');
    const eventType = String(body?.eventType ?? req.headers['x-vault-event-type'] ?? '');
    const timestamp = String(body?.timestamp ?? req.headers['x-vault-timestamp'] ?? '');

    if (!eventId || !eventType || !timestamp || body?.data === undefined) {
      res.status(400).json({ success: false, error: 'Invalid custody webhook payload' });
      return;
    }

    const message = `${timestamp}.${eventId}.${eventType}.${JSON.stringify(body.data)}`;
    const expectedSignature =
      'sha256=' + createHmac('sha256', config.HMAC_SECRET).update(message).digest('hex');

    const signatureValid = safeEqualString(signatureHeader, expectedSignature);
    if (!signatureValid) {
      logger.warn('[TestWebhookReceiver] Rejected webhook with invalid HMAC signature', {
        eventId,
        eventType,
      });
      res.status(401).json({ success: false, error: 'Invalid webhook signature' });
      return;
    }

    const record: ReceivedTestWebhook = {
      eventId,
      eventType,
      timestamp,
      signatureValid: true,
      receivedAt: new Date().toISOString(),
      data: body.data,
    };

    receivedTestWebhooks.unshift(record);
    if (receivedTestWebhooks.length > MAX_TEST_WEBHOOKS) {
      receivedTestWebhooks.pop();
    }

    logger.info('[TestWebhookReceiver] Verified and recorded custody webhook', {
      eventId,
      eventType,
    });

    res.status(200).json({
      success: true,
      verified: true,
      eventId,
      eventType,
    });
  });

  app.get('/webhook/test-receiver/events', portalAuth, (_req: Request, res: Response) => {
    res.json({
      success: true,
      count: receivedTestWebhooks.length,
      events: receivedTestWebhooks,
    });
  });

  // ---- Health check (no auth required) ----
  app.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      version: process.env['npm_package_version'] ?? '1.0.0',
      timestamp: new Date().toISOString(),
      requestId: uuidv4(),
    });
  });

  // ---- API routes ----
  app.use(API_PREFIX, apiRouter);

  // ---- 404 + Error handlers (must be last) ----
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
