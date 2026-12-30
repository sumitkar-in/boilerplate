import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

/** The state both the company and its parties are in. */
const STATE = '27';

/** What limits input credit: the composition scheme, a last day for claiming, and unpaid suppliers. */
describe('Input credit rules (e2e)', () => {
  let app: INestApplication<App>;
  const tenants: TestTenant[] = [];

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    for (const tenant of tenants) await teardownTestTenant(tenant);
    await app.close();
  });

  /** A company in India under a tax scheme, with a supplier, a customer and an 18% code. */
  async function company(scheme: string) {
    const tenant = await provisionTestTenant({ features: ['accounting'] });
    tenants.push(tenant);
    const token = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken as string;
    const call = (method: 'get' | 'post' | 'put', url: string, body?: object) =>
      request(app.getHttpServer())
        [method](`/api/v1/accounting${url}`)
        .set('Authorization', `Bearer ${token}`)
        .send(body);
    await call('post', '/chart/seed-default').expect(201);
    await call('post', '/voucher-types/seed-default').expect(201);
    await call('post', '/tax/presets/install').expect(201);
    await call('put', '/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    await call('put', '/tax/settings', {
      country: 'IN',
      jurisdictionCode: STATE,
      scheme,
    }).expect(200);
    const party = async (code: string, kind: string) => {
      const { id } = (
        await call('post', '/parties', { code, name: code, kind }).expect(201)
      ).body as { id: string };
      await call('put', `/parties/${id}/tax-profile`, {
        jurisdictionCode: STATE,
      }).expect(200);
      return id;
    };
    const groups = (await call('get', '/groups?limit=100').expect(200)).body
      .rows as Array<{ id: string; nature: string }>;
    const ledger = async (nature: string) => {
      return (
        await call('post', '/ledgers', {
          name: `Test ${nature}`,
          code: `T-${nature}`.toUpperCase(),
          nature,
          groupId: groups.find((g) => g.nature === nature)!.id,
        }).expect(201)
      ).body.id as string;
    };
    const vendor = await party('V1', 'vendor');
    const customer = await party('C1', 'customer');
    const rent = await ledger('expense');
    const income = await ledger('income');
    const codes = (await call('get', '/tax-codes?limit=50').expect(200)).body
      .rows as Array<{ id: string; code: string }>;
    const taxCodeId = codes.find((c) => c.code === 'TAX-18')!.id;
    const base = {
      date: '2026-06-02',
      currency: 'INR',
      dueDate: '2026-12-31',
    };
    const bill = async (billNo: string, billDate: string) =>
      (
        await call('post', '/invoices/purchase', {
          ...base,
          partyId: vendor,
          billNo,
          billDate,
          idempotencyKey: randomUUID(),
          items: [{ ledgerId: rent, amountMinor: '100000', taxCodeId }],
        }).expect(201)
      ).body as { number: string; totalMinor: string };
    const sale = async () =>
      (
        await call('post', '/invoices/sales', {
          ...base,
          partyId: customer,
          idempotencyKey: randomUUID(),
          items: [{ ledgerId: income, amountMinor: '100000', taxCodeId }],
        }).expect(201)
      ).body as { totalMinor: string };
    const credit = async (more = '') =>
      (await call('get', `/itc?limit=100${more}`).expect(200)).body
        .rows as Array<{
        number: string;
        giveBackMinor: string;
      }>;
    return { bill, sale, credit, call, vendor };
  }

  it('finds credit on a bill left unpaid too long, and claims none taken too late', async () => {
    const { bill, credit } = await company('regular');
    const old = await bill('OLD-1', '2025-04-02');
    // The last day for an invoice of 2024-25 was 30 November 2025.
    const late = await bill('OLD-2', '2024-05-02');
    expect(late.totalMinor).toBe('118000');
    const unpaid = await credit('&unpaid=true');
    expect(unpaid.map((r) => [r.number, r.giveBackMinor])).toEqual([
      [old.number, '9000'],
      [old.number, '9000'],
    ]);
    expect((await credit()).some((r) => r.number === late.number)).toBe(false);
  });

  it('charges and claims no tax under composition', async () => {
    const { bill, sale, credit } = await company('simplified');
    expect((await sale()).totalMinor).toBe('100000');
    expect((await bill('B-1', '2026-06-02')).totalMinor).toBe('118000');
    expect(await credit()).toEqual([]);
  });

  it('lists what a small supplier must be paid, by its last day', async () => {
    const { bill, call, vendor } = await company('group');
    await bill('M-1', '2026-06-02');
    const dues = async (query: string) =>
      (await call('get', `/bills/msme-dues?${query}`).expect(200)).body as {
        lateMinor: string;
        rows: Array<{ payBy: string; daysLate: number }>;
      };
    expect((await dues('asOf=2026-07-20')).rows).toEqual([]);
    const details = (body: object) =>
      call('put', `/parties/${vendor}/details`, body).expect(200);
    await details({ msmeClass: 'small' });
    // Nothing in writing: 15 days.
    expect((await dues('asOf=2026-07-20')).rows[0]).toMatchObject({
      payBy: '2026-06-17',
      daysLate: 33,
    });
    // However many days are agreed, 45 is the most.
    await details({ agreedCreditDays: 90 });
    const later = await dues('asOf=2026-07-20&late=true');
    expect(later.rows[0]).toMatchObject({ payBy: '2026-07-17', daysLate: 3 });
    expect(later.lateMinor).toBe('118000');
    expect((await dues('asOf=2026-07-17&late=true')).rows).toEqual([]);
  });
});
