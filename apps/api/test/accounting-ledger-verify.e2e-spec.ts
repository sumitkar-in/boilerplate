import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { AuditLogService } from '../src/core/common/audit-log.service';
import { LedgerVerifyService } from '../src/modules/accounting/ledger-verify.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Accounting ledger verifier (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let verifier: LedgerVerifyService;
  let audit: AuditLogService;
  const api = () => request(app.getHttpServer());
  const get = (url: string) =>
    api().get(`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  const post = (url: string, body: object = {}) =>
    api()
      .post(`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const run = () =>
    verifier.verify({
      tenantId: tenant.tenantId,
      schemaName: tenant.schemaName,
    });

  beforeAll(async () => {
    app = await createTestApp();
    verifier = new LedgerVerifyService(
      app.get(TenantDbService, { strict: false }),
      (audit = app.get(AuditLogService, { strict: false })),
    );
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await api()
      .put('/api/v1/accounting/settings/base-currency')
      .set('Authorization', `Bearer ${token}`)
      .send({ currency: 'INR' })
      .expect(200);
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('passes clean books and reports a stray ledger in a control group', async () => {
    const party = (
      await post('/accounting/parties', {
        code: 'ACME',
        name: 'Acme',
        kind: 'customer',
      }).expect(201)
    ).body;
    const rows = async (url: string) =>
      (await get(url).expect(200)).body.rows as Array<{
        id: string;
        name: string;
        code: string;
      }>;
    const groups = await rows('/accounting/groups?limit=200');
    const groupId = (name: string) => groups.find((g) => g.name === name)!.id;
    const ledger = async (code: string, group: string, nature: string) =>
      (
        await post('/accounting/ledgers', {
          code,
          name: code,
          nature,
          groupId: groupId(group),
        }).expect(201)
      ).body.id as string;
    const sales = await ledger('SALE', 'Sales', 'income');
    const typeId = (await rows('/accounting/voucher-types?search=JV')).find(
      (t) => t.code === 'JV',
    )!.id;
    const journal = (debit: string) =>
      post('/accounting/vouchers', {
        voucherTypeId: typeId,
        voucherDate: '2026-06-01',
        currency: 'INR',
        idempotencyKey: randomUUID(),
        lines: [
          { ledgerId: debit, side: 'debit', minor: '500' },
          { ledgerId: sales, side: 'credit', minor: '500' },
        ],
      }).expect(201);

    await journal(party.receivableLedgerId);
    expect(await run()).toEqual([]);

    const stray = await ledger('MISC', 'Trade Receivables', 'asset');
    await journal(stray);
    expect(await run()).toEqual([
      { check: 'control-account', ids: ['receivable', stray] },
    ]);
    const logged = await audit.list({
      tenantId: tenant.tenantId,
      action: 'accounting.verifier.failed',
    });
    expect(logged).toHaveLength(1);
  });
});
