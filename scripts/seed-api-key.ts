// ============================================================
// scripts/seed-api-key.ts
// Generates and seeds API keys in cv_api_keys table
// ============================================================

import 'dotenv/config';
import crypto from 'crypto';
import { getPool, sql } from '../src/db/connection';
import { TABLES } from '../src/utils/constants';

async function generateApiKey(callerName: string, isAdmin: boolean) {
  const pool = await getPool();
  const rawKey = 'cv_' + (isAdmin ? 'adm_' : 'live_') + crypto.randomBytes(24).toString('hex');
  const keyId = rawKey.slice(0, 12);
  const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

  await pool.request()
    .input('key_hash', sql.NVarChar, keyHash)
    .input('key_id', sql.NVarChar, keyId)
    .input('caller_name', sql.NVarChar, callerName)
    .input('is_admin', sql.Bit, isAdmin ? 1 : 0)
    .query(`
      INSERT INTO ${TABLES.API_KEYS} (key_hash, key_id, caller_name, is_admin, is_active)
      VALUES (@key_hash, @key_id, @caller_name, @is_admin, 1)
    `);

  return { callerName, rawKey, keyId, isAdmin };
}

async function main() {
  console.log('Seeding API keys into VaultDB...');
  const exchangeKey = await generateApiKey('AfricaCrypto-Exchange', false);
  const adminKey = await generateApiKey('CustodyVault-Admin', true);

  console.log('\n========================================================');
  console.log('       AFRICA CUSTODY VAULT — GENERATED API KEYS        ');
  console.log('========================================================');
  console.log('\n1. Exchange Backend API Key (For Wallet / Deposit / Withdrawal APIs):');
  console.log('   API Key  :', exchangeKey.rawKey);
  console.log('   Key ID   :', exchangeKey.keyId);
  console.log('   Caller   :', exchangeKey.callerName);
  console.log('\n2. Admin Dashboard API Key (For Administrative Actions):');
  console.log('   API Key  :', adminKey.rawKey);
  console.log('   Key ID   :', adminKey.keyId);
  console.log('   Caller   :', adminKey.callerName);
  console.log('\nShared HMAC Secret (from .env):');
  console.log('   ', process.env['HMAC_SECRET']);
  console.log('========================================================\n');

  process.exit(0);
}

main().catch(err => {
  console.error('Failed to seed API keys:', err);
  process.exit(1);
});
