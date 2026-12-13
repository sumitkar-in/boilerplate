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

describe('Accounting reports (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let jv: string;
  let suspense: string;
  let roundOff: string;
  const api = () => request(app.getHttpServer());
  const get = (url: string) =>
    api().get(`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  const post = (url: string, body: object = {}) =>
    api()
      .post(`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const voucher = (date: string, dr: string, cr: string, minor: string) =>
    post('/accounting/vouchers', {
      voucherTypeId: jv,
      voucherDate: date,
      currency: 'INR',
      idempotencyKey: `k-${randomUUID()}`,
      lines: [
        { ledgerId: dr, side: 'debit', minor },
        { ledgerId: cr, side: 'credit', minor },
      ],
    }).expect(201);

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
    await api()
      .put('/api/v1/accounting/settings/base-currency')
      .set('Authorization', `Bearer ${token}`)
      .send({ currency: 'INR' })
      .expect(200);
    jv = (
      await get('/accounting/voucher-types?search=JV').expect(200)
    ).body.rows.find((t: { code: string }) => t.code === 'JV').id;
    const ledgers = (
      await get('/accounting/ledgers?search=SYS-&limit=50').expect(200)
    ).body.rows as Array<{ id: string; code: string }>;
    suspense = ledgers.find((l) => l.code === 'SYS-SUSPENSE')!.id;
    roundOff = ledgers.find((l) => l.code === 'SYS-ROUND-OFF')!.id;
    // March: Dr suspense 1000 / Cr round-off 1000. April: Dr suspense 250 / Cr round-off 250.
    // April: Dr round-off 400 / Cr suspense 400. May: a 2^53+1 amount (exactness).
    await voucher('2026-03-10', suspense, roundOff, '1000');
    await voucher('2026-04-05', suspense, roundOff, '250');
    await voucher('2026-04-20', roundOff, suspense, '400');
    await voucher('2026-05-02', suspense, roundOff, '9007199254740993');
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('day book lists vouchers in date order with the range total', async () => {
    const all = (await get('/accounting/reports/day-book').expect(200)).body;
    expect(all.rows.map((r: { voucherDate: string }) => r.voucherDate)).toEqual(
      ['2026-03-10', '2026-04-05', '2026-04-20', '2026-05-02'],
    );
    expect(all.total).toBe(4);
    expect(all.rangeTotalMinor).toBe(
      (1000n + 250n + 400n + 9007199254740993n).toString(),
    );
    expect(all.rows[0]).toMatchObject({
      voucherTypeCode: 'JV',
      currency: 'INR',
    });
  });

  it('day book filters by range and type and pages without losing the range total', async () => {
    const apr = (
      await get(
        '/accounting/reports/day-book?from=2026-04-01&to=2026-04-30',
      ).expect(200)
    ).body;
    expect(apr.rows).toHaveLength(2);
    expect(apr.rangeTotalMinor).toBe('650');
    const page = (
      await get('/accounting/reports/day-book?limit=1&offset=1').expect(200)
    ).body;
    expect(page.rows).toHaveLength(1);
    expect(page.rows[0].voucherDate).toBe('2026-04-05');
    expect(page.total).toBe(4);
    expect(page.rangeTotalMinor).toBe(
      all(await get('/accounting/reports/day-book')),
    ); // whole range, not the page
    const none = (
      await get(
        `/accounting/reports/day-book?voucherTypeId=${randomUUID()}`,
      ).expect(200)
    ).body;
    expect(none).toMatchObject({ rows: [], total: 0, rangeTotalMinor: '0' });
  });

  it('ledger report gives opening, running balance and closing', async () => {
    const r = (
      await get(
        `/accounting/reports/ledger?ledgerId=${suspense}&from=2026-04-01&to=2026-04-30`,
      ).expect(200)
    ).body;
    expect(r.opening).toEqual({ minor: '1000', side: 'Dr' });
    expect(r.rows.map((x: { balance: object }) => x.balance)).toEqual([
      { minor: '1250', side: 'Dr' },
      { minor: '850', side: 'Dr' },
    ]);
    expect(r).toMatchObject({
      periodDebitMinor: '250',
      periodCreditMinor: '400',
      total: 2,
    });
    expect(r.closing).toEqual({ minor: '850', side: 'Dr' });
  });

  it('keeps the running balance right on a later page', async () => {
    const r = (
      await get(
        `/accounting/reports/ledger?ledgerId=${suspense}&from=2026-04-01&to=2026-04-30&limit=1&offset=1`,
      ).expect(200)
    ).body;
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].balance).toEqual({ minor: '850', side: 'Dr' });
    expect(r.closing).toEqual({ minor: '850', side: 'Dr' }); // totals cover the range, not the page
  });

  it('ledger report flips to the credit side and stays exact beyond 2^53', async () => {
    const r = (
      await get(`/accounting/reports/ledger?ledgerId=${roundOff}`).expect(200)
    ).body;
    const total = 1000n + 250n + 9007199254740993n - 400n;
    expect(r.closing).toEqual({ minor: total.toString(), side: 'Cr' });
    expect(r.opening).toEqual({ minor: '0', side: '' });
  });

  it('trial balance balances for any range, with opening carried forward', async () => {
    const apr = (
      await get(
        '/accounting/reports/trial-balance?from=2026-04-01&to=2026-04-30',
      ).expect(200)
    ).body;
    expect(apr.balanced).toBe(true);
    const row = apr.rows.find(
      (x: { ledgerId: string }) => x.ledgerId === suspense,
    );
    expect(row).toMatchObject({
      openingDebitMinor: '1000',
      openingCreditMinor: '0',
      debitMinor: '250',
      creditMinor: '400',
      closingDebitMinor: '850',
      closingCreditMinor: '0',
    });
    const t = apr.totals;
    expect(t.openingDebitMinor).toBe(t.openingCreditMinor);
    expect(t.debitMinor).toBe(t.creditMinor);
    expect(t.closingDebitMinor).toBe(t.closingCreditMinor);
    // a ledger with no movement and no balance is left out
    expect(
      apr.rows.every((x: { code: string }) =>
        ['SYS-SUSPENSE', 'SYS-ROUND-OFF'].includes(x.code),
      ),
    ).toBe(true);

    const whole = (await get('/accounting/reports/trial-balance').expect(200))
      .body;
    expect(whole.balanced).toBe(true);
    expect(whole.totals.debitMinor).toBe(
      (1000n + 250n + 400n + 9007199254740993n).toString(),
    );
  });

  it('rejects bad dates, inverted ranges, missing or bad ledger ids', async () => {
    await get('/accounting/reports/day-book?from=2026-02-30').expect(400);
    await get('/accounting/reports/day-book?from=nope').expect(400);
    await get(
      '/accounting/reports/trial-balance?from=2026-05-02&to=2026-05-01',
    ).expect(400);
    await get('/accounting/reports/day-book?limit=501').expect(400);
    await get('/accounting/reports/ledger').expect(400);
    await get('/accounting/reports/ledger?ledgerId=not-a-uuid').expect(400);
    await get(`/accounting/reports/ledger?ledgerId=${randomUUID()}`).expect(
      404,
    );
  });

  it('returns the base currency with every report', async () => {
    for (const url of [
      'day-book',
      'trial-balance',
      `ledger?ledgerId=${suspense}`,
    ]) {
      expect(
        (await get(`/accounting/reports/${url}`).expect(200)).body.currency,
      ).toBe('INR');
    }
  });

  it('is readable by a member', async () => {
    const email = `member-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email,
      role: 'member',
      password: 'E2eMemberPassw0rd!',
    }).expect(201);
    const member = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password: 'E2eMemberPassw0rd!' })
        .expect(201)
    ).body.accessToken;
    await api()
      .get('/api/v1/accounting/reports/trial-balance')
      .set('Authorization', `Bearer ${member}`)
      .expect(200);
  });
});

function all(res: { body: { rangeTotalMinor: string } }): string {
  return res.body.rangeTotalMinor;
}
