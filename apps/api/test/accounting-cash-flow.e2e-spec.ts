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

describe('Accounting cash flow (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  const api = () => request(app.getHttpServer());
  const get = (url: string) =>
    api().get(`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  const post = (url: string, body: object = {}) =>
    api()
      .post(`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const put = (url: string, body: object) =>
    api()
      .put(`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  type Group = {
    groupId: string;
    name: string;
    nature: string;
    effective: string;
  };
  let groups: Group[];

  beforeAll(async () => {
    app = await createTestApp();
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
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    groups = (await get('/accounting/chart/cash-flow-classes').expect(200))
      .body;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  const group = (name: string) => groups.find((g) => g.name === name)!;

  it('installs the default classes, inherited by child groups', () => {
    expect(group('Bank').effective).toBe('cash');
    expect(group('Property, Plant and Equipment').effective).toBe('investing');
    expect(group('Capital and Equity').effective).toBe('financing');
    expect(group('Trade Receivables').effective).toBe('operating');
  });

  it('explains the movement of cash', async () => {
    const ledger = async (code: string, groupName: string, nature: string) => {
      const groupId = (
        await get('/accounting/groups?limit=200').expect(200)
      ).body.rows.find((g: { name: string }) => g.name === groupName).id;
      return (
        await post('/accounting/ledgers', {
          code,
          name: code,
          groupId,
          nature,
        }).expect(201)
      ).body.id as string;
    };
    const bank = await ledger('HDFC', 'Bank', 'asset');
    const capital = await ledger('CAP', 'Capital and Equity', 'equity');
    const rent = await ledger('RENT', 'Operating Expenses', 'expense');
    const typeId = (
      await get('/accounting/voucher-types?search=JV').expect(200)
    ).body.rows.find((t: { code: string }) => t.code === 'JV').id;
    const journal = (debit: string, credit: string, minor: string) =>
      post('/accounting/vouchers', {
        voucherTypeId: typeId,
        voucherDate: '2026-06-01',
        currency: 'INR',
        idempotencyKey: randomUUID(),
        lines: [
          { ledgerId: debit, side: 'debit', minor },
          { ledgerId: credit, side: 'credit', minor },
        ],
      }).expect(201);
    await journal(bank, capital, '1000');
    await journal(rent, bank, '300');

    const flow = (await get('/accounting/reports/cash-flow').expect(200)).body;
    expect(flow.profitMinor).toBe('-300');
    expect(flow.financing.totalMinor).toBe('1000');
    expect(flow.closingCashMinor).toBe('700');
    expect(flow.balanced).toBe(true);

    const later = (
      await get('/accounting/reports/cash-flow?from=2026-07-01').expect(200)
    ).body;
    expect(later.openingCashMinor).toBe('700');
    expect(later.netChangeMinor).toBe('0');
  });

  it('refuses a liability as cash', async () => {
    await put('/accounting/chart/cash-flow-classes', {
      groupId: group('Trade Payables').groupId,
      cashFlowClass: 'cash',
    }).expect(400);
  });
});
