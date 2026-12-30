import { jest } from '@jest/globals';
import { NotificationsService } from '../src/modules/notifications';
import { OverdueRemindersService } from '../src/modules/accounting/overdue-reminders.service';
import type { TenantContext } from '../src/core/tenants/tenant-context';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Accounting provision and reminders (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let income: string;
  let codeId: Record<string, string>;
  let customerIn: { id: string; receivableLedgerId: string };
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test, t = token) =>
    r.set('Authorization', `Bearer ${t}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}, t = token) =>
    auth(api().post(`/api/v1${url}`), t).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
  const key = () => `k-${randomUUID()}`;
  const login = async (email: string, password: string, of = tenant) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', of.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const group = async (name: string) =>
    (
      await get(`/accounting/groups?search=${encodeURIComponent(name)}`).expect(
        200,
      )
    ).body.rows.find((g: { name: string }) => g.name === name).id as string;
  const ledger = async (code: string, nature: string, groupName: string) =>
    (
      await post('/accounting/ledgers', {
        name: code,
        code,
        nature,
        groupId: await group(groupName),
      }).expect(201)
    ).body.id as string;
  const sale = (over: Record<string, unknown> = {}) => ({
    partyId: customerIn.id,
    date: '2026-06-01',
    currency: 'INR',
    idempotencyKey: key(),
    dueDate: '2026-12-31',
    items: [
      { ledgerId: income, amountMinor: '100000', taxCodeId: codeId['TAX-18'] },
    ],
    ...over,
  });

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = await login(tenant.ownerEmail, tenant.ownerPassword);
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    await post('/accounting/tax/presets/install').expect(201);
    codeId = Object.fromEntries(
      (await get('/accounting/tax-codes?limit=50').expect(200)).body.rows.map(
        (c: { code: string; id: string }) => [c.code, c.id],
      ),
    );
    income = await ledger('INC-1', 'income', 'Sales');
    customerIn = (
      await post('/accounting/parties', {
        code: 'C-IN',
        name: 'Local',
        kind: 'customer',
      }).expect(201)
    ).body;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('drafts only the difference between what is called for and what is provided', async () => {
    const expense = await ledger('PDD-X', 'expense', 'Operating Expenses');
    const held = await ledger('PDD', 'asset', 'Cash');
    await post(
      '/accounting/invoices/sales',
      sale({
        dueDate: '2026-06-10',
        items: [{ ledgerId: income, amountMinor: '100000' }],
      }),
    ).expect(201);
    await get('/accounting/receivables-provision?asOf=2026-06-20').expect(409);
    const { buckets } = (
      await get('/accounting/settings/receivable-care').expect(200)
    ).body;
    const settings = {
      provisionRatesBp: buckets.map(() => 1000),
      provisionExpenseLedgerId: expense,
      provisionLedgerId: held,
      reminderDays: [7],
    };
    await put('/accounting/settings/receivable-care', {
      ...settings,
      provisionRatesBp: [1000],
    }).expect(400);
    await put('/accounting/settings/receivable-care', settings).expect(200);
    const found = (
      await get('/accounting/receivables-provision?asOf=2026-06-20').expect(200)
    ).body;
    expect(found).toMatchObject({ requiredMinor: '10000', bookedMinor: '0' });
    const draft = (
      await post('/accounting/receivables-provision', {
        asOf: '2026-06-20',
      }).expect(201)
    ).body;
    await post('/accounting/receivables-provision', {
      asOf: '2026-06-20',
    }).expect(409);
    await post(`/accounting/voucher-drafts/${draft.id}/post`).expect(200);
    await post('/accounting/receivables-provision', {
      asOf: '2026-06-20',
    }).expect(409);
    // Money received but not matched to the bill is not provided for.
    const { rows: types } = (
      await get('/accounting/voucher-types?limit=100').expect(200)
    ).body as { rows: Array<{ id: string; kind: string }> };
    const party = (
      await get(`/accounting/parties/${customerIn.id}`).expect(200)
    ).body as { receivableLedgerId: string };
    await post('/accounting/vouchers', {
      voucherTypeId: types.find((t) => t.kind === 'journal')!.id,
      voucherDate: '2026-06-15',
      currency: 'INR',
      idempotencyKey: key(),
      lines: [
        { ledgerId: held, side: 'debit', minor: '40000' },
        { ledgerId: party.receivableLedgerId, side: 'credit', minor: '40000' },
      ],
    }).expect(201);
    expect(
      (
        await get('/accounting/receivables-provision?asOf=2026-06-20').expect(
          200,
        )
      ).body.requiredMinor,
    ).toBe('6000');
  });

  it('mails an overdue customer once per stage', async () => {
    const mail = app.get(NotificationsService);
    const sent: string[] = [];
    const spy = jest.spyOn(mail, 'sendEmail').mockImplementation((_t, to) => {
      sent.push(to);
      return Promise.resolve(undefined as never);
    });
    await api()
      .patch(`/api/v1/accounting/parties/${customerIn.id}`)
      .set('x-tenant-id', tenant.slug)
      .set('Authorization', `Bearer ${token}`)
      .send({ email: 'customer@e2e.test' })
      .expect(200);
    const context = {
      tenantId: tenant.tenantId,
      schemaName: tenant.schemaName,
      userId: tenant.tenantId,
    } as TenantContext;
    const run = () =>
      app.get(OverdueRemindersService).run(context, '2026-06-30');
    expect(await run()).toBeGreaterThan(0);
    const first = sent.length;
    expect(await run()).toBe(0);
    expect(sent).toHaveLength(first);
    spy.mockRestore();
  });
});
