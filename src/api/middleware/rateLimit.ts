// ============================================================
// src/api/middleware/rateLimit.ts
// Per-IP rate limiting using express-rate-limit
// ============================================================

import rateLimit from 'express-rate-limit';
import { v4 as uuidv4 } from 'uuid';

const rateLimitHandler = (_req: unknown, res: { status: (n: number) => { json: (v: unknown) => void } }): void => {
  res.status(429).json({
    success: false,
    error: 'Too many requests — please slow down',
    requestId: uuidv4(),
  });
};

/** Standard limit: 10,000 requests per minute per IP (supports high-volume exchange sync behind single backend IP) */
export const standardRateLimit = rateLimit({
  windowMs: parseInt(process.env['RATE_LIMIT_WINDOW_MS'] ?? '60000', 10),
  max: parseInt(process.env['RATE_LIMIT_MAX_REQUESTS'] ?? '10000', 10),
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
});

/** Withdrawal limit: 300 per minute (all exchange withdrawals arrive from single exchange server IP) */
export const withdrawalRateLimit = rateLimit({
  windowMs: parseInt(process.env['RATE_LIMIT_WINDOW_MS'] ?? '60000', 10),
  max: parseInt(process.env['WITHDRAWAL_RATE_LIMIT_MAX'] ?? '300', 10),
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
});

/** Admin endpoints: 120 per minute */
export const adminRateLimit = rateLimit({
  windowMs: parseInt(process.env['RATE_LIMIT_WINDOW_MS'] ?? '60000', 10),
  max: parseInt(process.env['ADMIN_RATE_LIMIT_MAX'] ?? '120', 10),
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
});
