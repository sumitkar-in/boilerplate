import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { CostCentresService } from '../src/modules/accounting/cost-centres.service';
import { AccountingCsvProcessor } from '../src/modules/accounting/jobs/accounting-csv.processor';
import { PartiesService } from '../src/modules/accounting/parties.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Accounting cost centres (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let typeId: string;
  let expense: string;
  let cash: string;
  const api = () => request(app.getHttpServer());
  const get = (url: string) =>
    api().get(`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  const send = (
    method: 'post' | 'put' | 'patch' | 'delete',
    url: string,
    body: object = {},
  ) =>
    api()
      [method](`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const post = (url: string, body: object = {}) => send('post', url, body);
  const centre = async (code: string, parentId?: string) =>
    (
      await post('/accounting/cost-centres', {
        code,
        name: code,
        parentId,
      }).expect(201)
    ).body.id as string;
  const voucher = (
    costCentres: Array<{ costCentreId: string; minor: string }>,
    minor = '100',
    key: string = randomUUID(),
  ) => ({
    voucherTypeId: typeId,
    voucherDate: '2026-06-01',
    currency: 'INR',
    idempotencyKey: key,
    lines: [
      { ledgerId: expense, side: 'debit', minor, costCentres },
      { ledgerId: cash, side: 'credit', minor },
    ],
  });
  const profitLoss = async (query = '') =>
    (await get(`/accounting/reports/profit-loss${query}`).expect(200)).body;

  let sales: string;
  let north: string;
  let ops: string;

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
    await send('put', '/accounting/settings/base-currency', {
      currency: 'INR',
    }).expect(200);
    typeId = (
      await get('/accounting/voucher-types?search=JV').expect(200)
    ).body.rows.find((t: { code: string }) => t.code === 'JV').id;
    const ledgers = (await get('/accounting/ledgers?limit=200').expect(200))
      .body.rows as Array<{ id: string; nature: string }>;
    expense = ledgers.find((l) => l.nature === 'expense')!.id;
    cash = ledgers.find((l) => l.nature === 'asset')!.id;
    sales = await centre('SALES');
    north = await centre('SALES-NORTH', sales);
    ops = await centre('OPS');
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('refuses a split that does not add up, and one on an asset ledger', async () => {
    await post(
      '/accounting/vouchers',
      voucher([{ costCentreId: ops, minor: '99' }]),
    ).expect(400);
    const onAsset = voucher([]);
    onAsset.lines[1] = {
      ...onAsset.lines[1],
      costCentres: [{ costCentreId: ops, minor: '100' }],
    };
    await post('/accounting/vouchers', onAsset).expect(400);
  });

  it('reports a parent with its children and adds up to the profit and loss', async () => {
    await post(
      '/accounting/vouchers',
      voucher([
        { costCentreId: north, minor: '60' },
        { costCentreId: ops, minor: '40' },
      ]),
    ).expect(201);
    await post('/accounting/vouchers', voucher([], '25')).expect(201);
    expect((await profitLoss()).expense.totalMinor).toBe('125');
    expect(
      (await profitLoss(`?costCentreId=${sales}`)).expense.totalMinor,
    ).toBe('60');

    const pivot = (
      await get('/accounting/reports/by-cost-centre/profit-loss').expect(200)
    ).body;
    expect(pivot.expenseTotals.byCostCentre[north]).toBe('60');
    expect(pivot.expenseTotals.byCostCentre[ops]).toBe('40');
    expect(pivot.expenseTotals.byCostCentre[pivot.unassignedKey]).toBe('25');
    expect(pivot.expenseTotals.totalMinor).toBe('125');

    const ledger = (
      await get(
        `/accounting/reports/ledger?ledgerId=${expense}&costCentreId=${ops}`,
      ).expect(200)
    ).body;
    expect(ledger.periodDebitMinor).toBe('40');
    expect(ledger.rows).toHaveLength(1);
  });

  it('refuses a replay with a different split and nets a reversal to zero', async () => {
    const key = randomUUID();
    const body = voucher([{ costCentreId: ops, minor: '100' }], '100', key);
    const posted = (await post('/accounting/vouchers', body).expect(201)).body;
    await post(
      '/accounting/vouchers',
      voucher([{ costCentreId: north, minor: '100' }], '100', key),
    ).expect(409);
    const before = (await profitLoss(`?costCentreId=${ops}`)).expense;
    await post(`/accounting/vouchers/${posted.id}/reverse`, {
      idempotencyKey: randomUUID(),
    }).expect(201);
    const after = (await profitLoss(`?costCentreId=${ops}`)).expense;
    expect(BigInt(before.totalMinor) - BigInt(after.totalMinor)).toBe(100n);
    const detail = (await get(`/accounting/vouchers/${posted.id}`).expect(200))
      .body;
    expect(detail.lines[0].costCentres).toEqual([
      { costCentreId: ops, minor: '100' },
    ]);
  });

  it('keeps the tree sound and keeps a used centre', async () => {
    await send('patch', `/accounting/cost-centres/${sales}`, {
      parentId: north,
    }).expect(400);
    await send('delete', `/accounting/cost-centres/${ops}`).expect(409);
    await post('/accounting/cost-centres', {
      code: 'ops',
      name: 'Again',
    }).expect(409);
    await send('patch', `/accounting/cost-centres/${ops}`, {
      isActive: false,
    }).expect(200);
    await post(
      '/accounting/vouchers',
      voucher([{ costCentreId: ops, minor: '100' }]),
    ).expect(400);
  });

  it('imports and exports centres through the worker processor', async () => {
    const processor = new AccountingCsvProcessor(
      {} as never,
      app.get(PartiesService, { strict: false }),
      // Exports are not written to disk in the test.
      {
        uploadFile: (a: { path: string }) => Promise.resolve({ key: a.path }),
      } as never,
      app.get(CostCentresService, { strict: false }),
      {} as never,
    );
    const context = {
      tenantId: tenant.tenantId,
      tenantSlug: tenant.slug,
      schemaName: tenant.schemaName,
      userId: randomUUID(),
    };
    const job = (name: string, data: object) =>
      ({
        name,
        data: { tenant: context, resource: 'cost-centres', ...data },
        updateProgress: () => Promise.resolve(),
      }) as unknown as Parameters<typeof processor.process>[0];
    const result = await processor.process(
      job('import', {
        csv: 'code,name,parentCode\nHR,People,\nHR-IN,India,hr\nops,Taken,\nX,Orphan,nowhere',
      }),
    );
    expect(result).toMatchObject({ created: 2, existing: 1, skipped: 1 });
    await expect(
      processor.process(job('export', { query: {} })),
    ).resolves.toMatchObject({ rowCount: 5 });
  });

  it('keeps a default cost centre on a ledger and clears it', async () => {
    const group = (await get('/accounting/groups?limit=200')).body.rows.find(
      (g: { nature: string }) => g.nature === 'expense',
    );
    const body = {
      code: 'DEF-CC',
      name: 'Defaulted',
      nature: 'expense',
      groupId: group.id,
    };
    await post('/accounting/ledgers', {
      ...body,
      defaultCostCentreId: randomUUID(),
    }).expect(404);
    const made = (
      await post('/accounting/ledgers', {
        ...body,
        defaultCostCentreId: ops,
      }).expect(201)
    ).body;
    expect(made.defaultCostCentreId).toBe(ops);
    const cleared = await send('patch', `/accounting/ledgers/${made.id}`, {
      defaultCostCentreId: null,
    }).expect(200);
    expect(cleared.body.defaultCostCentreId).toBeNull();
  });

  it('lets the tenant choose which natures carry a cost centre', async () => {
    const res = await send('put', '/accounting/cost-centres/settings', {
      natures: ['income'],
    }).expect(200);
    expect(res.body).toEqual({ natures: ['income'], isDefault: false });
    await post(
      '/accounting/vouchers',
      voucher([{ costCentreId: north, minor: '100' }]),
    ).expect(400);
  });
});
