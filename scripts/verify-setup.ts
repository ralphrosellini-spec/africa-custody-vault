// ============================================================
// scripts/verify-setup.ts
// Verifies production infrastructure on Tokyo server:
// 1. AWS RDS SQL Server (VaultDB) connection & table health
// 2. AWS Secrets Manager master seed retrieval via IAM Role
// 3. Derives Omnibus addresses for all 9 chains (for gas funding)
//
// Run: npm run verify:setup
// ============================================================

import 'dotenv/config';
import sql from 'mssql';
import { awsSecretsClient } from '../src/kms/AwsSecretsClient.js';
import { deriveOmnibusAddress } from '../src/kms/Deriver.js';
import { SUPPORTED_NETWORKS } from '../src/utils/constants.js';

async function main(): Promise<void> {
  console.log('========================================================');
  console.log('       AFRICA CUSTODY VAULT — AWS PRODUCTION VERIFIER    ');
  console.log('========================================================\n');

  // -----------------------------------------------------------
  // 1. Test AWS RDS Database Connection
  // -----------------------------------------------------------
  const server = process.env['DB_SERVER'] ?? process.env['DB_HOST'] ?? 'localhost';
  const isAwsRds = server.includes('.rds.amazonaws.com');
  const dbName = process.env['DB_NAME'] ?? 'VaultDB';

  console.log(`[1/3] Testing RDS Connection: ${server}:${process.env['DB_PORT'] ?? 1433} / ${dbName}`);

  const dbConfig: sql.config = {
    server,
    port: parseInt(process.env['DB_PORT'] ?? '1433', 10),
    database: dbName,
    user: process.env['DB_USER'] ?? 'vault_app',
    password: process.env['DB_PASSWORD'] ?? '',
    options: {
      encrypt: process.env['DB_ENCRYPT'] !== 'false'
        ? (process.env['DB_ENCRYPT'] === 'true' || isAwsRds)
        : false,
      trustServerCertificate: process.env['DB_TRUST_SERVER_CERT'] === 'true'
        ? true
        : !isAwsRds,
      enableArithAbort: true,
    },
    connectionTimeout: 15_000,
    requestTimeout: 20_000,
  };

  let pool: sql.ConnectionPool | null = null;
  try {
    pool = await sql.connect(dbConfig);
    console.log('   ✅ Successfully connected to AWS RDS SQL Server!\n');

    // Check tables
    const expectedTables = [
      'cv_migrations',
      'cv_users',
      'cv_wallets',
      'cv_deposits',
      'cv_withdrawals',
      'cv_internal_transfers',
      'cv_ledger_events',
      'cv_api_keys',
      'cv_config',
    ];

    console.log('   Checking Database Tables:');
    const tableResult = await pool.request().query<{ name: string }>(`
      SELECT name FROM sys.tables WHERE name LIKE 'cv_%'
    `);
    const existingTables = new Set(tableResult.recordset.map((r) => r.name));

    let allTablesPresent = true;
    for (const t of expectedTables) {
      if (existingTables.has(t)) {
        console.log(`   • ${t.padEnd(25)}: ✅ EXISTS`);
      } else {
        console.log(`   • ${t.padEnd(25)}: ❌ MISSING (run 'npm run db:migrate')`);
        allTablesPresent = false;
      }
    }

    if (!allTablesPresent) {
      console.warn('\n   ⚠️ Some tables are missing. Please execute: npm run db:migrate\n');
    } else {
      // Check config table count
      const configCount = await pool.request().query<{ cnt: number }>(`
        SELECT COUNT(*) as cnt FROM cv_config
      `);
      console.log(`   • Total config keys seeded: ${configCount.recordset[0]?.cnt ?? 0}`);
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`   ❌ Failed to connect to RDS: ${msg}\n`);
  } finally {
    if (pool) await pool.close();
  }

  // -----------------------------------------------------------
  // 2. Test AWS Secrets Manager via IAM Role
  // -----------------------------------------------------------
  console.log('\n[2/3] Testing AWS Secrets Manager via IAM Role:');
  const secretName = process.env['SECRET_NAME'] ?? 'custody-vault-master-seed';
  console.log(`   Target Secret: '${secretName}'`);

  let masterSeed: Buffer | null = null;
  try {
    masterSeed = await awsSecretsClient.getMasterSeed();
    console.log(`   ✅ Master seed retrieved successfully via IAM Role! (Length: ${masterSeed.length} bytes)`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`   ❌ Failed to fetch master seed: ${msg}`);
  }

  // -----------------------------------------------------------
  // 3. Derive Omnibus Vault Addresses (if master seed is available)
  // -----------------------------------------------------------
  if (masterSeed) {
    console.log('\n[3/3] Omnibus Vault Addresses (Central Cold/Warm Reserve):');
    console.log('   These addresses receive all auto-swept user funds & send withdrawals:');

    try {
      for (const network of SUPPORTED_NETWORKS) {
        const derived = await deriveOmnibusAddress(masterSeed, network);
        console.log(`   • ${network.padEnd(10)}: ${derived.address}`);
      }
    } catch (err: unknown) {
      console.error('   ❌ Address derivation error:', err);
    } finally {
      masterSeed.fill(0); // Wipe master seed immediately
    }
  } else {
    console.log('\n[3/3] Skipping Omnibus address derivation (Master seed not retrieved).');
  }

  console.log('\n========================================================');
  console.log('                   VERIFICATION COMPLETE                ');
  console.log('========================================================\n');
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
