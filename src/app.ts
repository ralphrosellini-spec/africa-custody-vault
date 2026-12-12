// ============================================================
// src/app.ts — Express application setup
// ============================================================

import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { createHmac, timingSafeEqual } from 'crypto';
import helmet from 'helmet';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import apiRouter from './api/index';
import { errorHandler, notFoundHandler } from './api/middleware/errorHandler';
import { API_PREFIX, REQUIRED_CONFIRMATIONS, TABLES } from './utils/constants';
import { config } from './utils/config';
import { logger } from './utils/logger';
import { getPool, sql } from './db/connection';
import { verifyTotpCode, createSessionToken, verifySessionToken } from './utils/totp';
import { getDashboardHtml } from './views/dashboard';
import { getAdminLoginHtml } from './views/adminAuth';
import { WalletService } from './services/WalletService';
import { DepositService } from './services/DepositService';
import { SweepService } from './services/SweepService';
import { ReconciliationService } from './services/ReconciliationService';
import { WithdrawalService } from './services/WithdrawalService';
import { PortalOverviewService, PHASE1_ASSETS_CATALOG } from './services/PortalOverviewService';
import { omnibusWithdrawalSchema, sweepSchema } from './api/middleware/validate';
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

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    result[key] = decodeURIComponent(val);
  }
  return result;
}

function getExpectedAdminCreds(): { username: string; password?: string; totpSecret?: string } {
  return {
    username: config.ADMIN_USERNAME ?? config.PORTAL_USERNAME ?? 'admin',
    password: config.ADMIN_PASSWORD ?? config.PORTAL_PASSWORD,
    totpSecret: config.ADMIN_TOTP_SECRET,
  };
}

function getAuthenticatedAdmin(req: Request): { username: string } | null {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies['cv_admin_session'];
  if (!token) return null;
  return verifySessionToken(token, config.HMAC_SECRET);
}

/**
 * Enforce strict host separation between API domain (vault.africacrypto.com)
 * and Admin domain (vault-admin.africacrypto.com). Localhost/SSM tunnel allows both.
 */
function enforceDomainSeparation(req: Request, res: Response, next: NextFunction): void {
  const rawHost = (req.headers.host ?? req.hostname ?? '').split(':')[0]?.toLowerCase() ?? '';
  const reqPath = req.path.toLowerCase();

  if (rawHost === 'vault-admin.africacrypto.com') {
    if (reqPath === '/api' || reqPath.startsWith('/api/')) {
      res.status(403).json({
        success: false,
        error: 'Exchange API endpoints are disabled on vault-admin.africacrypto.com',
      });
      return;
    }
  } else if (rawHost === 'vault.africacrypto.com') {
    const allowedApiPaths =
      reqPath.startsWith('/api/') ||
      reqPath === '/health' ||
      reqPath === '/webhook/test-receiver';
    if (!allowedApiPaths) {
      res.status(403).json({
        success: false,
        error: 'Admin portal routes are disabled on vault.africacrypto.com',
      });
      return;
    }
  }

  next();
}

/**
 * Compulsory Admin Session + 2FA auth for admin portal / demo API routes.
 * Active whenever ADMIN_PASSWORD (or PORTAL_PASSWORD) is configured.
 */
function portalAuth(req: Request, res: Response, next: NextFunction): void {
  const creds = getExpectedAdminCreds();
  if (!creds.password) {
    next();
    return;
  }

  const session = getAuthenticatedAdmin(req);
  if (!session) {
    res.status(401).json({ success: false, error: 'Admin login and 2FA verification required' });
    return;
  }

  next();
}

export function createApp(): express.Application {
  const app = express();
  app.set('trust proxy', 1);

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

  // ---- Request logging & domain separation ----
  app.use((req: Request, _res, next) => {
    logger.info('[HTTP] Incoming request', {
      method: req.method,
      path: req.path,
      ip: req.ip,
    });
    next();
  });
  app.use(enforceDomainSeparation);

  // ---- Brand Assets (served only on Admin Portal / localhost due to domain separation) ----
  const publicAssetsDir = fs.existsSync(path.join(__dirname, '../public/assets'))
    ? path.join(__dirname, '../public/assets')
    : path.join(process.cwd(), 'public/assets');
  if (fs.existsSync(publicAssetsDir)) {
    app.use('/assets', express.static(publicAssetsDir, { maxAge: '1d' }));
  }

  // ---- Admin Authentication (Compulsory Login + TOTP 2FA) ----
  app.post('/admin/login', (req: Request, res: Response) => {
    const creds = getExpectedAdminCreds();
    if (!creds.password || !creds.totpSecret) {
      res.status(503).json({
        success: false,
        error: 'Admin login and mandatory 2FA secret are not configured on server',
      });
      return;
    }

    const body = req.body as { username?: string; password?: string; totpCode?: string };
    const username = String(body?.username ?? '').trim();
    const password = String(body?.password ?? '');
    const totpCode = String(body?.totpCode ?? '').trim();

    if (!safeEqualString(username, creds.username) || !safeEqualString(password, creds.password)) {
      logger.warn('[AdminAuth] Failed login attempt (bad credentials)', { username, ip: req.ip });
      res.status(401).json({ success: false, error: 'Invalid username or password' });
      return;
    }

    if (!verifyTotpCode(creds.totpSecret, totpCode)) {
      logger.warn('[AdminAuth] Failed login attempt (invalid 2FA code)', { username, ip: req.ip });
      res.status(401).json({ success: false, error: 'Invalid 6-digit 2FA authenticator code' });
      return;
    }

    const token = createSessionToken(username, config.HMAC_SECRET);
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const cookieParts = [
      `cv_admin_session=${encodeURIComponent(token)}`,
      'HttpOnly',
      'SameSite=Lax',
      'Path=/',
      'Max-Age=28800',
    ];
    if (isHttps) cookieParts.push('Secure');
    res.setHeader('Set-Cookie', cookieParts.join('; '));

    logger.info('[AdminAuth] Admin logged in with compulsory 2FA', { username, ip: req.ip });
    res.json({ success: true });
  });

  app.post('/admin/logout', (_req: Request, res: Response) => {
    res.setHeader('Set-Cookie', 'cv_admin_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    res.json({ success: true });
  });

  app.post('/admin-portal/emergency-pause', portalAuth, async (req: Request, res: Response) => {
    try {
      const { paused, reason } = req.body as { paused?: boolean; reason?: string };
      if (typeof paused !== 'boolean') {
        res.status(400).json({ success: false, error: 'paused boolean is required' });
        return;
      }
      const pool = await getPool();
      const admin = getAuthenticatedAdmin(req);
      await pool.request()
        .input('value', sql.NVarChar, String(paused))
        .input('reason', sql.NVarChar, String(reason ?? 'Admin portal action'))
        .input('updated_by', sql.NVarChar, admin?.username ?? 'admin-portal')
        .query(`
          UPDATE ${TABLES.CONFIG}
          SET [value] = @value,
              description = @reason,
              updated_at = SYSDATETIMEOFFSET(),
              updated_by = @updated_by
          WHERE [key] = 'emergency_pause'
        `);
      res.json({ success: true, data: { emergencyPause: paused, reason } });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  // ---- Interactive Portal Dashboard (Requires 2FA Login when configured) ----
  app.get('/', (req: Request, res: Response) => {
    const creds = getExpectedAdminCreds();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (creds.password && !getAuthenticatedAdmin(req)) {
      res.send(getAdminLoginHtml());
      return;
    }
    res.send(getDashboardHtml());
  });

  // ---- Demo & Portal Services ----
  const demoWalletService = new WalletService();
  const demoDepositService = new DepositService();
  const demoSweepService = new SweepService();
  const demoReconciliationService = new ReconciliationService();
  const demoWithdrawalService = new WithdrawalService();
  const portalOverviewService = new PortalOverviewService();
  const receivedTestWebhooks: ReceivedTestWebhook[] = [];

  // ---- Production Admin Portal Data & Action Routes ----
  app.get('/admin-portal/overview', portalAuth, async (_req: Request, res: Response) => {
    try {
      const data = await portalOverviewService.getOverview();
      res.json({ success: true, data, assetsCatalog: PHASE1_ASSETS_CATALOG });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/admin-portal/onchain-balances', portalAuth, async (_req: Request, res: Response) => {
    try {
      const data = await portalOverviewService.getOnChainBalances();
      res.json({ success: true, data });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/admin-portal/users', portalAuth, async (req: Request, res: Response) => {
    try {
      const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
      const users = await portalOverviewService.getUsers(search);
      res.json({ success: true, data: users });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/admin-portal/users/:externalUserId', portalAuth, async (req: Request, res: Response) => {
    try {
      const extId = String(req.params['externalUserId'] ?? '').trim();
      if (!extId) {
        res.status(400).json({ success: false, error: 'externalUserId is required' });
        return;
      }
      const detail = await portalOverviewService.getUserDetail(extId);
      res.json({ success: true, data: detail });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/admin-portal/transactions', portalAuth, async (_req: Request, res: Response) => {
    try {
      const data = await portalOverviewService.getTransactions(40);
      res.json({ success: true, data });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/admin-portal/webhooks', portalAuth, (_req: Request, res: Response) => {
    res.json({
      success: true,
      data: {
        config: eventEmitter.getWebhookConfig(),
        deliveries: eventEmitter.getDeliveryLogs(),
        recentEvents: eventEmitter.getRecentEvents(),
      },
    });
  });

  app.post('/admin-portal/webhooks/test', portalAuth, async (_req: Request, res: Response) => {
    try {
      const result = await eventEmitter.sendTestWebhookPing();
      res.json({ success: true, data: result });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/admin-portal/sweep', portalAuth, async (req: Request, res: Response) => {
    const parsed = sweepSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Invalid externalUserId or network' });
      return;
    }
    try {
      const txHash = await demoSweepService.triggerSweep(parsed.data.externalUserId, parsed.data.network);
      res.json({ success: true, data: { txHash } });
    } catch (err) {
      res.status(500).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/admin-portal/omnibus-withdrawal', portalAuth, async (req: Request, res: Response) => {
    const parsed = omnibusWithdrawalSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: parsed.error.issues.map((i) => i.message).join(', ') });
      return;
    }
    try {
      const admin = getAuthenticatedAdmin(req);
      const withdrawal = await demoWithdrawalService.createOmnibusWithdrawal({
        asset: parsed.data.asset as Asset,
        network: parsed.data.network,
        destinationAddress: parsed.data.destinationAddress,
        grossAmount: parsed.data.grossAmount,
        requestorIp: req.ip ?? '127.0.0.1',
        requestorApiKeyId: `admin-portal:${admin?.username ?? 'admin'}`,
      });
      res.status(202).json({ success: true, data: withdrawal });
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode ?? 500;
      res.status(status).json({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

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
