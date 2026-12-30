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

describe('TDS challans, certificates and returns (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let vendor: string;
  let expense: string;
  let cash: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
  const bill = async (amountMinor: string) =>
    (
      await post('/accounting/invoices/purchase', {
        partyId: vendor,
        billNo: randomUUID().slice(0, 8),
        date: '2026-05-02',
        currency: 'INR',
        idempotencyKey: randomUUID(),
        withholdingSection: section,
        items: [{ ledgerId: expense, amountMinor }],
      }).expect(201)
    ).body.id as string;
  let section: string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken as string;
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    const groups = (await get('/accounting/groups?limit=200').expect(200)).body
      .rows as Array<{ id: string; nature: string }>;
    const ledger = async (code: string, nature: string) =>
      (
        await post('/accounting/ledgers', {
          name: code,
          code,
          nature,
          groupId: groups.find((g) => g.nature === nature)!.id,
        }).expect(201)
      ).body.id as string;
    expense = await ledger('FEES-W', 'expense');
    const payable = await ledger('TDS-W', 'liability');
    cash = (
      await get('/accounting/ledgers?limit=200').expect(200)
    ).body.rows.find((l: { nature: string }) => l.nature === 'asset').id;
    await post('/accounting/withholding/sections/install', {
      tdsLedgerId: payable,
      tcsLedgerId: payable,
    }).expect(201);
    section = (
      await get('/accounting/withholding/sections').expect(200)
    ).body.find(
      (s: {
        kind: string;
        singleThresholdMinor: string | null;
        annualThresholdMinor: string | null;
      }) => s.kind === 'tds',
    ).code;
    vendor = (
      await post('/accounting/parties', {
        code: 'W1',
        name: 'Consultant',
        kind: 'vendor',
      }).expect(201)
    ).body.id;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('seals a PAN and only ever returns its mask', async () => {
    const url = `/accounting/withholding/parties/${vendor}/pan`;
    await put(url, { pan: 'nope' }).expect(400);
    const saved = (await put(url, { pan: 'abcpe1234f' }).expect(200)).body;
    expect(saved).toMatchObject({
      masked: 'XXXXXX234F',
      payeeType: 'individual',
    });
    expect(JSON.stringify((await get(url)).body)).not.toContain('ABCPE1234F');
  });

  it('charges the higher rate, in whole rupees, until a PAN is given', async () => {
    const nameless = (
      await post('/accounting/parties', {
        code: 'W0',
        name: 'No PAN yet',
        kind: 'vendor',
      }).expect(201)
    ).body.id as string;
    const deducted = async (billNo: string, amountMinor: string) => {
      const { id } = (
        await post('/accounting/invoices/purchase', {
          partyId: nameless,
          billNo,
          date: '2026-05-10',
          currency: 'INR',
          idempotencyKey: `no-pan-${billNo}`,
          withholdingSection: 'DIRECTOR',
          items: [{ ledgerId: expense, amountMinor }],
        }).expect(201)
      ).body as { id: string };
      const { rows } = (
        await get('/accounting/withholding/entries?limit=100').expect(200)
      ).body as { rows: Array<{ voucherId: string; amountMinor: string }> };
      return rows.find((e) => e.voucherId === id)!.amountMinor;
    };
    // 20% of 1,002.00 is 200.40; 10% once the PAN is known is 100.20.
    expect(await deducted('NP-1', '100200')).toBe('20000');
    await put(`/accounting/withholding/parties/${nameless}/pan`, {
      pan: 'ABCPE1234F',
    }).expect(200);
    expect(await deducted('NP-2', '100200')).toBe('10000');
    const last = (kind: string) =>
      get(
        `/accounting/withholding/last-section?partyId=${nameless}&kind=${kind}`,
      ).expect(200);
    expect((await last('tds')).body.sectionCode).toBe('DIRECTOR');
    expect((await last('tcs')).body.sectionCode).toBeNull();
  });

  it('applies a lower rate up to its limit and pays each deduction once', async () => {
    await post('/accounting/withholding/certificates', {
      partyId: vendor,
      sectionCode: section,
      reference: 'LDC-1',
      rateBp: 0,
      validFrom: '2026-04-01',
      validTo: '2027-03-31',
      limitMinor: '10000000',
    }).expect(201);
    await bill('10000000');
    const taxed = await bill('50000000');
    const q = '/accounting/withholding/returns?kind=tds&year=2026&quarter=1';
    const rows = (await get(q).expect(200)).body.rows as Array<{
      voucherId: string;
      amountMinor: string;
      challanNo: string | null;
    }>;
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.voucherId !== taxed)!.amountMinor).toBe('0');
    expect(
      Number(rows.find((r) => r.voucherId === taxed)!.amountMinor),
    ).toBeGreaterThan(0);
    const challan = {
      kind: 'tds',
      challanNo: 'CH-1',
      paidOn: '2026-06-07',
      paidFromLedgerId: cash,
      voucherIds: [taxed],
    };
    expect(
      (await post('/accounting/withholding/challans', challan).expect(201)).body
        .posted,
    ).toBe(true);
    await post('/accounting/withholding/challans', challan).expect(409);
    const after = (await get(q).expect(200)).body;
    expect(
      after.rows.find((r: { voucherId: string }) => r.voucherId === taxed)
        .challanNo,
    ).toBe('CH-1');
    await put('/accounting/withholding/issued', {
      kind: 'tds',
      year: 2026,
      quarter: 1,
      partyId: vendor,
      issuedOn: '2026-07-10',
    }).expect(200);
    expect((await get(q).expect(200)).body.issued).toHaveLength(1);
  });

  it('deducts on an advance and not again on the bill it pays for', async () => {
    const supplier = (
      await post('/accounting/parties', {
        code: 'W2',
        name: 'Paid ahead',
        kind: 'vendor',
      }).expect(201)
    ).body.id as string;
    const groups = (await get('/accounting/groups?limit=200').expect(200)).body
      .rows as Array<{ id: string; name: string }>;
    const money = (
      await post('/accounting/ledgers', {
        name: 'Till',
        code: 'TILL-W',
        nature: 'asset',
        groupId: groups.find((g) => g.name === 'Cash')!.id,
      }).expect(201)
    ).body.id as string;
    const paid = {
      partyId: supplier,
      sectionCode: section,
      date: '2026-05-10',
      amountMinor: '50000000',
      moneyLedgerId: money,
      idempotencyKey: randomUUID(),
    };
    const made = (await post('/accounting/advances/payment', paid).expect(201))
      .body as { voucherId: string };
    expect(
      (await post('/accounting/advances/payment', paid).expect(201)).body,
    ).toMatchObject({ replayed: true, voucherId: made.voucherId });
    const lines = (
      await get(`/accounting/vouchers/${made.voucherId}`).expect(200)
    ).body.lines as Array<{ debitMinor: string; creditMinor: string }>;
    expect(lines).toHaveLength(3);
    expect(lines[0].debitMinor).toBe('50000000');

    // Gross stays open as the advance, and it is not refunded past the deduction.
    await post('/accounting/advances/refund', {
      voucherId: made.voucherId,
      lineNo: 1,
      date: '2026-05-11',
      amountMinor: '100',
      moneyLedgerId: money,
      idempotencyKey: randomUUID(),
    }).expect(409);

    const later = (amountMinor: string) =>
      post('/accounting/invoices/purchase', {
        partyId: supplier,
        billNo: randomUUID().slice(0, 8),
        date: '2026-05-20',
        currency: 'INR',
        idempotencyKey: randomUUID(),
        withholdingSection: section,
        items: [{ ledgerId: expense, amountMinor }],
      }).expect(201);
    const taxOf = async (voucherId: string) =>
      (
        (await get('/accounting/withholding/entries?limit=50').expect(200)).body
          .rows as Array<{ voucherId: string; amountMinor: string }>
      ).find((r) => r.voucherId === voucherId)!.amountMinor;
    expect(Number(await taxOf(made.voucherId))).toBeGreaterThan(0);
    expect(await taxOf((await later('50000000')).body.id as string)).toBe('0');
    expect(
      Number(await taxOf((await later('20000000')).body.id as string)),
    ).toBeGreaterThan(0);
  });
});
