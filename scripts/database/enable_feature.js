// Enables the visitors feature for every tenant: applies the module's migrations to each tenant schema first, then
// switches the flag on, so a tenant is never flagged on without its tables. Exits non-zero if any tenant fails.
'use strict';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const { Client } = require('pg');
const { applyPendingMigrations } = require('./lib/migration-runner');

const FEATURE_KEY = 'visitors';
const MIGRATIONS_DIR = path.join(__dirname, '../../apps/api/src/modules/visitors/migrations');

async function main() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  let failed = 0;
  try {
    const { rows } = await client.query('SELECT id, schema_name FROM tenants ORDER BY created_at');
    for (const row of rows) {
      try {
        await applyPendingMigrations(client, row.schema_name, MIGRATIONS_DIR);
        await client.query(
          'INSERT INTO feature_flags (tenant_id, feature_key, enabled, enabled_at) VALUES ($1, $2, true, now()) ON CONFLICT (tenant_id, feature_key) DO UPDATE SET enabled = true',
          [row.id, FEATURE_KEY],
        );
        console.log(`Enabled ${FEATURE_KEY} for tenant ${row.id}`);
      } catch (err) {
        failed += 1;
        console.error(`Could not enable ${FEATURE_KEY} for tenant ${row.id}: ${err.message}`);
      }
    }
  } finally {
    await client.end();
  }
  if (failed > 0) {
    console.error(`${failed} tenant(s) failed. Cached feature flags refresh on their own expiry.`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
