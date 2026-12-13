import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import type { App } from 'supertest/types';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { EventRegistry } from '../src/core/events/event-registry.service';
import { OutboxRelayService } from '../src/core/events/outbox-relay.service';
import { FeatureFlagsService } from '../src/core/feature-flags/feature-flags.service';
import { WorkerModule } from '../src/worker.module';
import { CrmLeadConvertedHandler } from '../src/modules/accounting/events/crm-lead-converted.handler';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('T-181 crm.lead.converted creates the accounting party (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let pool: Pool;
  let token: string;
  let relay: OutboxRelayService;
  let ctx: { id: string; schemaName: string };
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const q = <T extends object = Record<string, unknown>>(
    text: string,
    p: unknown[] = [],
  ) => pool.query(text, p).then((r) => r.rows as T[]);
  const schema = () => `"${tenant.schemaName}"`;

  const convert = async (company: string, email: string) => {
    const lead = (
      await post('/crm/leads', { name: 'Ada', email, company }).expect(201)
    ).body;
    return (await post(`/crm/leads/${lead.id}/convert`, {}).expect(201))
      .body as {
      account: { id: string };
    };
  };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['crm', 'accounting'] });
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    ctx = { id: tenant.tenantId, schemaName: tenant.schemaName };
    relay = new OutboxRelayService(
      app.get(TenantDbService),
      app.get(EventRegistry),
      app.get(FeatureFlagsService),
      app.get(ConfigService),
    );
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
  });
  afterAll(async () => {
    await pool.end();
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('is registered by the API app and, with its dependencies, by the worker', async () => {
    expect(
      app
        .get(EventRegistry)
        .handlersFor('crm.lead.converted')
        .map((h) => h.name),
    ).toContain('accounting.crm-lead-converted');
    // The relay runs in the worker: its module graph must load accounting (and org), or the handler never fires.
    const worker = await Test.createTestingModule({
      imports: [WorkerModule],
    }).compile();
    try {
      expect(
        worker.get(CrmLeadConvertedHandler, { strict: false }),
      ).toBeDefined();
    } finally {
      await worker.close();
    }
  });

  it('retries without half-writing when the chart is not installed, then succeeds once it is', async () => {
    const { account } = await convert('Grace Hopper Ltd', 'grace@example.test');
    const t0 = new Date(Date.now() + 10_000);
    await relay.drainTenant(ctx, t0);
    const [row] = await q<{
      status: string;
      attempts: number;
      last_error: string;
    }>(
      `SELECT status, attempts, last_error FROM ${schema()}.event_outbox WHERE payload->>'accountId' = $1`,
      [account.id],
    );
    expect(row).toMatchObject({ status: 'pending', attempts: 1 });
    expect(row.last_error).toMatch(/default chart/i);
    expect(await q(`SELECT 1 FROM ${schema()}.ac_parties`)).toHaveLength(0);
    expect(
      (
        await q<{ accounting_party_id: string | null }>(
          `SELECT accounting_party_id FROM ${schema()}.crm_accounts WHERE id = $1`,
          [account.id],
        )
      )[0].accounting_party_id,
    ).toBeNull();

    await post('/accounting/chart/seed-default').expect(201);
    await relay.drainTenant(ctx, new Date(t0.getTime() + 60_000));
    const [party] = await q<{
      id: string;
      code: string;
      name: string;
      kind: string;
      crm_account_id: string;
      receivable_ledger_id: string;
    }>(
      `SELECT id, code, name, kind, crm_account_id, receivable_ledger_id FROM ${schema()}.ac_parties`,
    );
    expect(party).toMatchObject({
      name: 'Grace Hopper Ltd',
      kind: 'customer',
      crm_account_id: account.id,
      code: `CRM-${account.id.replace(/-/g, '')}`,
    });
    expect(party.receivable_ledger_id).toBeTruthy();
    const [linked] = await q<{ accounting_party_id: string }>(
      `SELECT accounting_party_id FROM ${schema()}.crm_accounts WHERE id = $1`,
      [account.id],
    );
    expect(linked.accounting_party_id).toBe(party.id);
    const [done] = await q<{ status: string }>(
      `SELECT status FROM ${schema()}.event_outbox WHERE payload->>'accountId' = $1`,
      [account.id],
    );
    expect(done.status).toBe('dispatched');
  });

  it('is idempotent: replaying the event makes no second party', async () => {
    const { account } = await convert('Idempotent Co', 'id@example.test');
    await relay.drainTenant(ctx);
    expect(
      await q(
        `SELECT 1 FROM ${schema()}.ac_parties WHERE crm_account_id = $1`,
        [account.id],
      ),
    ).toHaveLength(1);
    // Force the same event to run again, as a crash after the handler but before dispatch would.
    await q(
      `DELETE FROM ${schema()}.event_inbox WHERE handler = 'accounting.crm-lead-converted'`,
    );
    await q(
      `UPDATE ${schema()}.event_outbox SET status = 'pending', next_attempt_at = now() WHERE payload->>'accountId' = $1`,
      [account.id],
    );
    await relay.drainTenant(ctx, new Date(Date.now() + 5_000));
    expect(
      await q(
        `SELECT 1 FROM ${schema()}.ac_parties WHERE crm_account_id = $1`,
        [account.id],
      ),
    ).toHaveLength(1);
    expect(
      await q(`SELECT 1 FROM ${schema()}.ac_ledgers WHERE code = $1`, [
        `R-CRM-${account.id.replace(/-/g, '')}`,
      ]),
    ).toHaveLength(1);
  });

  it('leaves an account that already has a party alone', async () => {
    const { account } = await convert('Linked By Hand', 'hand@example.test');
    const manual = (
      await post('/accounting/parties', {
        code: 'MANUAL',
        name: 'Hand party',
        kind: 'customer',
      }).expect(201)
    ).body;
    await q(
      `UPDATE ${schema()}.crm_accounts SET accounting_party_id = $1 WHERE id = $2`,
      [manual.id, account.id],
    );
    await relay.drainTenant(ctx);
    expect(
      await q(
        `SELECT 1 FROM ${schema()}.ac_parties WHERE crm_account_id = $1`,
        [account.id],
      ),
    ).toHaveLength(0);
  });

  it('keeps personal data out of the event payload', async () => {
    const rows = await q<{ payload: Record<string, unknown> }>(
      `SELECT payload FROM ${schema()}.event_outbox WHERE event_type = 'crm.lead.converted'`,
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(Object.keys(r.payload).sort()).toEqual([
        'accountId',
        'contactId',
        'dealId',
        'leadId',
      ]);
      expect(JSON.stringify(r.payload)).not.toMatch(/@example\.test/);
    }
  });
});
