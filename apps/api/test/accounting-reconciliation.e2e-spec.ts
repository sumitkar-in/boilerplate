import { toXlsx } from '../src/modules/accounting/domain/xlsx';
import { statementCsv } from '../src/modules/accounting/domain/statement-sheet';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { BankStatementsService } from '../src/modules/accounting/bank-statements.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Accounting bank reconciliation (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let statements: BankStatementsService;
  let account: { id: string; ledgerId: string };
  let types: Array<{ id: string; code: string }>;
  let income: string;
  let expense: string;
  let ownerId: string;
  const api = () => request(app.getHttpServer());
  const get = (url: string) =>
    api().get(`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  const post = (url: string, body: object = {}) =>
    api()
      .post(`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const base = '/accounting/reconciliations';
  const header = 'date,description,reference,withdrawal,deposit';

  const journal = async (
    date: string,
    debit: string,
    credit: string,
    minor: string,
  ) =>
    (
      await post('/accounting/vouchers', {
        voucherTypeId: types.find((t) => t.code === 'JV')!.id,
        voucherDate: date,
        currency: 'INR',
        idempotencyKey: randomUUID(),
        lines: [
          { ledgerId: debit, side: 'debit', minor },
          { ledgerId: credit, side: 'credit', minor },
        ],
      }).expect(201)
    ).body.id as string;

  const importStatement = (opening: string, closing: string, rows: string[]) =>
    statements.import(
      {
        tenantId: tenant.tenantId,
        schemaName: tenant.schemaName,
        userId: ownerId,
      },
      {
        bankAccountId: account.id,
        openingBalanceMinor: opening,
        closingBalanceMinor: closing,
        csv: [header, ...rows].join('\n'),
      },
    );

  const lines = async (status = 'all') =>
    (
      await get(
        `${base}/lines?bankAccountId=${account.id}&status=${status}`,
      ).expect(200)
    ).body.rows as Array<{ id: string; description: string }>;
  const report = async () =>
    (
      await get(
        `${base}/report?bankAccountId=${account.id}&asOf=2026-06-30`,
      ).expect(200)
    ).body;
  const match = (lineId: string, voucherId: string, lineNo: number) =>
    post(`${base}/lines/${lineId}/match`, {
      entries: [{ voucherId, lineNo }],
      idempotencyKey: randomUUID(),
    });

  beforeAll(async () => {
    app = await createTestApp();
    statements = app.get(BankStatementsService, { strict: false });
    tenant = await provisionTestTenant({ features: ['accounting'] });
    const login = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body;
    token = login.accessToken;
    ownerId = JSON.parse(
      Buffer.from(token.split('.')[1], 'base64url').toString(),
    ).sub as string;
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await api()
      .put('/api/v1/accounting/settings/base-currency')
      .set('Authorization', `Bearer ${token}`)
      .send({ currency: 'INR' })
      .expect(200);
    account = (
      await post('/accounting/bank-accounts', {
        code: 'HDFC',
        name: 'HDFC current',
        accountType: 'current',
        bankName: 'HDFC Bank',
        accountLast4: '1234',
      }).expect(201)
    ).body;
    types = (await get('/accounting/voucher-types?limit=100').expect(200)).body
      .rows;
    const groups = (await get('/accounting/groups?limit=200').expect(200)).body
      .rows as Array<{ id: string; name: string }>;
    const ledger = async (code: string, group: string, nature: string) =>
      (
        await post('/accounting/ledgers', {
          code,
          name: code,
          nature,
          groupId: groups.find((g) => g.name === group)!.id,
        }).expect(201)
      ).body.id as string;
    income = await ledger('SALE', 'Sales', 'income');
    expense = await ledger('CHG', 'Finance Costs', 'expense');
    await post(`/accounting/bank-accounts/${account.id}/opening`, {
      date: '2026-06-01',
      side: 'debit',
      amountMinor: '100000',
      idempotencyKey: randomUUID(),
    }).expect(201);
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('reconciles the statement to the books once everything is matched', async () => {
    const sale = await journal('2026-06-02', account.ledgerId, income, '50000');
    await journal('2026-06-29', expense, account.ledgerId, '30000');

    await expect(
      importStatement('100000', '1', ['2026-06-03,Sale,,,500']),
    ).rejects.toThrow(/add up/);
    await importStatement('100000', '148000', [
      '2026-06-03,Sale,N1,,500',
      '2026-06-30,Bank charges,,20,',
    ]);
    await expect(
      importStatement('100000', '148000', [
        '2026-06-03,Sale,N1,,500',
        '2026-06-30,Bank charges,,20,',
      ]),
    ).rejects.toThrow(/already has/);

    // With only the default branch there is nothing to choose: the voucher takes it.
    const main = (await get('/org/branches').expect(200)).body.rows[0];
    expect(
      (await get(`/accounting/vouchers/${sale}`).expect(200)).body,
    ).toMatchObject({ branchId: main.id });

    const [receipt, charge] = await lines();
    const candidates = (
      await get(
        `${base}/candidates?bankAccountId=${account.id}&statementLineId=${receipt.id}`,
      ).expect(200)
    ).body.rows;
    expect(candidates[0]).toMatchObject({
      voucherId: sale,
      amountMinor: '50000',
    });

    // The wrong amount is refused by the database at commit.
    await match(charge.id, sale, 1).expect(400);
    await match(receipt.id, sale, 1).expect(201);
    await match(receipt.id, sale, 1).expect(409);

    let r = await report();
    expect(r).toMatchObject({
      statementMinor: '148000',
      bookMinor: '120000',
      unclearedMinor: '-30000',
      unbookedMinor: '-2000',
      differenceMinor: '0',
    });

    // The bank charge gets a voucher and is matched: only the unpresented cheque is left.
    const booked = await journal(
      '2026-06-30',
      expense,
      account.ledgerId,
      '2000',
    );
    await match(charge.id, booked, 2).expect(201);
    r = await report();
    expect(r).toMatchObject({
      unbookedMinor: '0',
      differenceMinor: '0',
      bookMinor: '118000',
    });
    expect(r.uncleared).toHaveLength(1);

    // Reversing a matched voucher keeps the match; the reversal is simply one more uncleared entry.
    await post(`/accounting/vouchers/${booked}/reverse`, {
      voucherDate: '2026-06-30',
      idempotencyKey: randomUUID(),
    }).expect(201);
    r = await report();
    expect(r).toMatchObject({ differenceMinor: '0', bookMinor: '120000' });
    expect(r.uncleared).toHaveLength(2);
  });

  it('keeps history when a match is undone', async () => {
    const [receipt] = await lines('matched');
    const body = { idempotencyKey: randomUUID() };
    await post(`${base}/lines/${receipt.id}/unmatch`, body).expect(201);
    await post(`${base}/lines/${receipt.id}/unmatch`, body).expect(201);
    expect(await lines('unmatched')).toHaveLength(1);
    expect((await report()).differenceMinor).toBe('0');

    const statementId = (
      await get(`${base}/statements?bankAccountId=${account.id}`).expect(200)
    ).body.rows[0].id;
    await api()
      .delete(`/api/v1${base}/statements/${statementId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(409);
  });

  it('suggests but never matches, and books what only the bank has', async () => {
    const a = await journal('2026-07-02', account.ledgerId, income, '700');
    await journal('2026-07-02', account.ledgerId, income, '700');
    await importStatement('148000', '148650', [
      '2026-07-02,Twin,N9,,7.00',
      '2026-07-05,Fee,N10,0.50,',
    ]);
    const { rows } = (
      await get(`${base}/suggestions?bankAccountId=${account.id}`).expect(200)
    ).body;
    const twin = rows.find((r: any) => r.description === 'Twin');
    expect(twin.sure).toBe(false);
    expect(twin.entries.map((e: any) => e.voucherId)).toContain(a);
    expect(await lines('matched')).not.toContainEqual(
      expect.objectContaining({ description: 'Twin' }),
    );
    const fee = (await lines('unmatched')).find(
      (l) => l.description === 'Fee',
    )!;
    const body = { ledgerId: expense, idempotencyKey: randomUUID() };
    await post(`${base}/lines/${fee.id}/voucher`, body).expect(201);
    await post(`${base}/lines/${fee.id}/voucher`, body).expect(409);
    expect((await lines('unmatched')).map((l) => l.description)).not.toContain(
      'Fee',
    );
  });

  it('keeps cheque details and closes each day of the book', async () => {
    await post('/accounting/vouchers', {
      voucherTypeId: types.find((t) => t.code === 'JV')!.id,
      voucherDate: '2026-08-03',
      currency: 'INR',
      idempotencyKey: randomUUID(),
      instrumentNo: '000123',
      instrumentDate: '2026-08-02',
      lines: [
        { ledgerId: account.ledgerId, side: 'debit', minor: '900' },
        { ledgerId: income, side: 'credit', minor: '900' },
      ],
    }).expect(201);
    const range = `ledgerId=${account.ledgerId}&from=2026-08-01&to=2026-08-31`;
    const book = (await get(`/accounting/reports/ledger?${range}`).expect(200))
      .body;
    expect(book.rows[0].reference).toBe('000123 · 2026-08-02');
    const [day] = (
      await get(`/accounting/reports/books/daily?${range}`).expect(200)
    ).body.rows;
    expect(day).toMatchObject({ date: '2026-08-03', receivedMinor: '900' });
    expect(BigInt(day.closingMinor) - BigInt(day.openingMinor)).toBe(900n);
  });

  it('reads a statement workbook and points out repeated lines', async () => {
    const xlsx = await toXlsx({
      title: 'Statement',
      columns: header.split(',').map((key) => ({ key, header: key })),
      rows: [0, 1].map(() => ({
        date: '2026-09-01',
        description: 'Repeat',
        reference: 'R1',
        withdrawal: '',
        deposit: '1.00',
      })),
    });
    const csv = await statementCsv(xlsx.toString('base64'));
    await importStatement('148650', '148850', csv.split('\r\n').slice(1));
    const { rows } = (
      await get(`${base}/duplicates?bankAccountId=${account.id}`).expect(200)
    ).body;
    expect(rows).toContainEqual(
      expect.objectContaining({ reference: 'R1', count: 2 }),
    );
  });

  it('narrows the day book to one kind and states the ratios', async () => {
    const range = 'from=2026-06-01&to=2026-09-30';
    const all = (await get(`/accounting/reports/day-book?${range}`).expect(200))
      .body;
    let parts = 0;
    for (const kind of [
      'journal',
      'payment',
      'receipt',
      'contra',
      'sales',
      'purchase',
    ]) {
      parts += (
        await get(`/accounting/reports/day-book?${range}&kind=${kind}`).expect(
          200,
        )
      ).body.total;
    }
    expect(all.total).toBeGreaterThan(0);
    expect(parts).toBe(all.total);
    await get(`/accounting/reports/day-book?kind=x`).expect(400);
    for (const by of ['type', 'date', 'month']) {
      const grouped = (
        await get(`/accounting/reports/day-book?${range}&groupBy=${by}`).expect(
          200,
        )
      ).body;
      expect(
        grouped.groups.reduce(
          (n: number, g: { count: number }) => n + g.count,
          0,
        ),
      ).toBe(all.total);
    }
    const { ratios } = (
      await get(`/accounting/reports/ratios?${range}`).expect(200)
    ).body;
    expect(Object.keys(ratios).sort()).toEqual([
      'current',
      'debtToEquity',
      'netMarginPercent',
      'quick',
    ]);
  });

  it('shows on the dashboard what the books show', async () => {
    const range = 'from=2026-06-01&to=2026-09-30';
    const board = (
      await get(`/accounting/reports/dashboard?${range}`).expect(200)
    ).body;
    const pl = (
      await get(`/accounting/reports/profit-loss?${range}`).expect(200)
    ).body;
    expect(board.incomeMinor).toBe(pl.income.totalMinor);
    const top = (list: Array<{ amountMinor: string }>) =>
      list.reduce((sum, g) => sum + BigInt(g.amountMinor), 0n).toString();
    expect(top(board.groups.income)).toBe(pl.income.totalMinor);
    expect(top(board.groups.expense)).toBe(pl.expense.totalMinor);
    const sections = (
      await get(`/accounting/reports/profit-loss/sections?${range}`).expect(200)
    ).body;
    expect(board.grossProfitMinor).toBe(sections.grossProfitMinor[0]);
    // Only money taken in on a receipt voucher is a collection.
    await post('/accounting/vouchers', {
      voucherTypeId: types.find((t) => t.code === 'RV')!.id,
      voucherDate: '2026-07-15',
      currency: 'INR',
      idempotencyKey: randomUUID(),
      lines: [
        { ledgerId: account.ledgerId, side: 'debit', minor: '1234' },
        { ledgerId: income, side: 'credit', minor: '1234' },
      ],
    }).expect(201);
    const after = (
      await get(`/accounting/reports/dashboard?${range}`).expect(200)
    ).body;
    expect(
      BigInt(after.collectionsMinor) - BigInt(board.collectionsMinor),
    ).toBe(1234n);
    expect(board.profitMinor).toBe(pl.profitMinor);
    expect(board.months.map((m: any) => m.month)).toEqual([
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
    ]);
    const book = (
      await get(
        `/accounting/reports/ledger?ledgerId=${account.ledgerId}&${range}`,
      ).expect(200)
    ).body;
    expect(after.bankMinor).toBe(book.closing.minor);
  });
});
