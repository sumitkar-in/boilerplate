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

describe('Accounting defaults and print settings (e2e)', () => {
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
  const put = (url: string, body: object, as = token) =>
    api().put(`/api/v1${url}`).set('Authorization', `Bearer ${as}`).send(body);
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
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  type Ledger = {
    id: string;
    code: string;
    name: string;
    nature: string;
    isContra: boolean;
  };
  let cash: Ledger;
  let sales: Ledger;
  let purchases: Ledger;
  let customer: string;
  const date = '2026-06-01';
  const items = [{ amountMinor: '10000' }];

  beforeAll(async () => {
    // The default chart has the groups; a business adds its own income and expense ledgers.
    type Group = {
      id: string;
      name: string;
      nature: string;
      children?: Group[];
    };
    const groups = (await get('/accounting/chart/tree').expect(200))
      .body as Group[];
    const find = (
      list: Group[],
      match: (g: Group) => boolean,
    ): Group | undefined => {
      for (const g of list) {
        const found = match(g) ? g : find(g.children ?? [], match);
        if (found) return found;
      }
    };
    const make = async (code: string, nature: string, group?: string) =>
      (
        await post('/accounting/ledgers', {
          nature,
          code,
          name: code,
          groupId: find(groups, (g) =>
            group ? g.name === group : g.nature === nature,
          )!.id,
        }).expect(201)
      ).body as Ledger;
    sales = await make('SALES', 'income');
    purchases = await make('PURCHASES', 'expense');
    cash = await make('TILL', 'asset', 'Cash');
    customer = (
      await post('/accounting/parties', {
        code: 'C001',
        name: 'Asha Traders',
        kind: 'customer',
      }).expect(201)
    ).body.id;
  });

  const invoice = (billNo: string) =>
    post('/accounting/invoices/sales', {
      date,
      currency: 'INR',
      partyId: customer,
      narration: billNo,
      items,
      idempotencyKey: randomUUID(),
    });
  const expense = (amountMinor: string, extra: object = {}) =>
    post('/accounting/expenses', {
      date,
      currency: 'INR',
      items: [{ ledgerId: purchases.id, amountMinor }],
      idempotencyKey: randomUUID(),
      ...extra,
    });

  it('uses the default sales ledger and paid-from account when a document names none', async () => {
    await invoice('D-1').expect(400);
    await expense('100').expect(400);
    await put('/accounting/settings/defaults', {
      salesLedgerId: purchases.id,
    }).expect(400);
    await put('/accounting/settings/defaults', {
      cashLedgerId: sales.id,
    }).expect(400);
    await put('/accounting/settings/defaults', {
      salesLedgerId: sales.id,
      cashLedgerId: cash.id,
    }).expect(200);
    const voucher = (await invoice('D-2').expect(201)).body;
    expect(
      voucher.lines.map((l: { ledgerId: string }) => l.ledgerId),
    ).toContain(sales.id);
    const paid = (await expense('100').expect(201)).body;
    expect(paid.lines.map((l: { ledgerId: string }) => l.ledgerId)).toContain(
      cash.id,
    );
  });

  it('uses the default purchase ledger, bank account and branch', async () => {
    const vendor = (
      await post('/accounting/parties', {
        code: 'V001',
        name: 'Vikram Supplies',
        kind: 'vendor',
      }).expect(201)
    ).body.id;
    const branch = (
      await post('/org/branches', { code: 'PUNE', name: 'Pune' }).expect(201)
    ).body.id;
    const bank = (
      await post('/accounting/bank-accounts', {
        code: 'HDFC',
        name: 'HDFC current',
        accountType: 'current',
        bankName: 'HDFC Bank',
        ifsc: 'HDFC0001234',
        accountLast4: '6789',
      }).expect(201)
    ).body;
    await put('/accounting/settings/defaults', {
      purchaseLedgerId: purchases.id,
      cashLedgerId: null,
      bankLedgerId: bank.ledgerId,
      branchId: branch,
    }).expect((r) => {
      if (r.status !== 200) throw new Error(JSON.stringify(r.body));
    });
    const bill = (
      await post('/accounting/invoices/purchase', {
        date,
        currency: 'INR',
        partyId: vendor,
        billNo: 'B-1',
        items,
        idempotencyKey: randomUUID(),
      }).expect(201)
    ).body;
    expect(bill.branchId).toBe(branch);
    expect(bill.lines.map((l: { ledgerId: string }) => l.ledgerId)).toContain(
      purchases.id,
    );
    const paid = (await expense('100').expect(201)).body;
    expect(paid.lines.map((l: { ledgerId: string }) => l.ledgerId)).toContain(
      bank.ledgerId,
    );
    await put('/accounting/settings/defaults', {
      blockNegativeCash: true,
    }).expect(200);
    await expense('100').expect(400);
    await put('/accounting/settings/defaults', {
      blockNegativeCash: false,
    }).expect(200);
    await put('/accounting/settings/defaults', {
      cashLedgerId: cash.id,
      branchId: null,
    }).expect(200);
  });

  it('refuses to take cash below zero only when told to', async () => {
    await expense('100').expect(201);
    await put('/accounting/settings/defaults', {
      blockNegativeCash: true,
    }).expect(200);
    await expense('100').expect(400);
    // Money that comes in tomorrow does not pay for today.
    const types = (await get('/accounting/voucher-types?limit=100').expect(200))
      .body.rows as { id: string; code: string }[];
    const receive = (minor: string, voucherDate: string) =>
      post('/accounting/vouchers', {
        voucherTypeId: types.find((t) => t.code === 'AJ')!.id,
        voucherDate,
        currency: 'INR',
        idempotencyKey: randomUUID(),
        lines: [
          { ledgerId: cash.id, side: 'debit', minor },
          { ledgerId: sales.id, side: 'credit', minor },
        ],
      }).expect(201);
    await receive('500000', '2026-06-02');
    await expense('100').expect(400);
    await receive('500000', date);
    await expense('100').expect(201);
    await invoice('D-3').expect(201);
    await put('/accounting/settings/defaults', {
      blockNegativeCash: false,
    }).expect(200);
    await expense('100').expect(201);
  });

  it('prints vouchers under the title, footer and terms that were set', async () => {
    await put('/accounting/settings/print', {
      title: 'Memo',
      footer: 'Subject to local jurisdiction',
      terms: 'Goods once sold are not taken back',
    }).expect(200);
    const saved = (await get('/accounting/settings/defaults').expect(200)).body;
    expect(saved.print.title).toBe('Memo');
    const voucher = (
      await invoice('D-4').expect((r) => {
        if (r.status !== 201) throw new Error(JSON.stringify(r.body));
      })
    ).body;
    const pdf = await get(`/accounting/vouchers/${voucher.id}/pdf`).expect(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
  });

  it('adds adjustment and opening voucher types', async () => {
    const types = (await get('/accounting/voucher-types?limit=100').expect(200))
      .body.rows as { code: string }[];
    expect(types.map((t) => t.code)).toEqual(
      expect.arrayContaining(['AJ', 'OB']),
    );
  });

  it('lets a member read the settings of the books but never change them', async () => {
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
    await put(
      '/accounting/settings/defaults',
      { blockNegativeCash: true },
      member,
    ).expect(403);
    await put('/accounting/settings/print', { title: 'x' }, member).expect(403);
  });

  it('shows what is waiting and never offers the requester their own decision', async () => {
    const types = (await get('/accounting/voucher-types?limit=100').expect(200))
      .body.rows as {
      id: string;
      code: string;
    }[];
    await put('/accounting/settings/draft-approval', {
      kinds: ['journal'],
    }).expect(200);
    const draft = (
      await post('/accounting/voucher-drafts', {
        voucherTypeId: types.find((x) => x.code === 'JV')!.id,
        voucherDate: date,
        currency: 'INR',
        lines: [
          { ledgerId: purchases.id, side: 'debit', minor: '500' },
          { ledgerId: cash.id, side: 'credit', minor: '500' },
        ],
      }).expect(201)
    ).body;
    await post(`/accounting/voucher-drafts/${draft.id}/submit`).expect(200);
    const listed = await get('/accounting/approvals');
    if (listed.status !== 200) throw new Error(JSON.stringify(listed.body));
    const waiting = listed.body;
    expect(waiting).toHaveLength(1);
    expect(waiting[0]).toMatchObject({
      type: 'voucher-draft',
      id: draft.id,
      mine: true,
      canDecide: false,
    });
  });
});
