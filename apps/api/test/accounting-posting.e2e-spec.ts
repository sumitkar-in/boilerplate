import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Accounting posting engine (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let tenantDb: TenantDbService;
  let typeId: string;
  let cash: string;
  let suspense: string;
  let roundOff: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
  const patch = (url: string, body: object) =>
    auth(api().patch(`/api/v1${url}`)).send(body);
  const ctx = () => ({ id: tenant.tenantId, schemaName: tenant.schemaName });
  // Drizzle wraps the Postgres error; surface the trigger's own message (on `cause`) so tests can match it.
  const dbRun = <T>(
    fn: Parameters<TenantDbService['withTenantDb']>[1],
  ): Promise<T> =>
    (tenantDb.withTenantDb(ctx(), fn) as Promise<T>).catch(
      (e: { message: string; cause?: { message?: string } }) => {
        throw new Error(e.cause?.message ?? e.message);
      },
    );
  const raw = (q: ReturnType<typeof sql>) => dbRun((db) => db.execute(q));
  const key = () => `k-${randomUUID()}`;

  const body = (over: Record<string, unknown> = {}) => ({
    voucherTypeId: typeId,
    voucherDate: '2026-06-01',
    currency: 'INR',
    narration: 'test',
    idempotencyKey: key(),
    lines: [
      { ledgerId: suspense, side: 'debit', minor: '10000' },
      { ledgerId: roundOff, side: 'credit', minor: '10000' },
    ],
    ...over,
  });

  beforeAll(async () => {
    app = await createTestApp();
    tenantDb = app.get(TenantDbService);
    tenant = await provisionTestTenant({ features: ['accounting'] });
    const login = await api()
      .post('/api/v1/auth/login')
      .set('x-tenant-id', tenant.slug)
      .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
      .expect(201);
    token = login.body.accessToken;
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    const jv = (
      await get('/accounting/voucher-types?search=JV').expect(200)
    ).body.rows.find((t: { code: string }) => t.code === 'JV');
    typeId = jv.id;
    const ledgers = (
      await get('/accounting/ledgers?search=SYS-&limit=50').expect(200)
    ).body.rows as Array<{ id: string; code: string }>;
    suspense = ledgers.find((l) => l.code === 'SYS-SUSPENSE')!.id;
    roundOff = ledgers.find((l) => l.code === 'SYS-ROUND-OFF')!.id;
    cash = ledgers.find((l) => l.code === 'SYS-OPENING-BALANCE')!.id;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('refuses to post until the base currency is set, then fixes it', async () => {
    await post('/accounting/vouchers', body()).expect(409);
    await put('/accounting/settings/base-currency', { currency: 'XXX' }).expect(
      400,
    );
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    expect((await get('/accounting/settings').expect(200)).body).toMatchObject({
      baseCurrency: 'INR',
    });
    await post('/accounting/vouchers', body({ currency: 'USD' })).expect(400);
  });

  it('posts a balanced voucher, numbers it from the series and returns amounts as strings', async () => {
    const res = await post('/accounting/vouchers', body()).expect(201);
    expect(res.body).toMatchObject({
      number: 'JV/2026-27/00001',
      totalMinor: '10000',
      currency: 'INR',
      replayed: false,
    });
    expect(res.body.lines).toHaveLength(2);
    expect(res.body.lines[0]).toMatchObject({
      lineNo: 1,
      debitMinor: '10000',
      creditMinor: '0',
    });
    expect(res.body.lines[1]).toMatchObject({
      lineNo: 2,
      debitMinor: '0',
      creditMinor: '10000',
    });
    const detail = (
      await get(`/accounting/vouchers/${res.body.id}`).expect(200)
    ).body;
    expect(detail.lines).toHaveLength(2);
    const list = (await get('/accounting/vouchers').expect(200)).body;
    expect(list.rows[0].totalMinor).toBe('10000');
    expect(typeof list.rows[0].numberValue).toBe('string');
    const events = await raw(
      sql`SELECT event_type FROM event_outbox WHERE event_type = 'accounting.voucher.posted'`,
    );
    expect(events.rows.length).toBe(1);
  });

  it('is idempotent: a retry returns the original, a changed request with the same key conflicts', async () => {
    const req = body();
    const first = await post('/accounting/vouchers', req).expect(201);
    const again = await post('/accounting/vouchers', req).expect(201);
    expect(again.body).toMatchObject({
      id: first.body.id,
      number: first.body.number,
      replayed: true,
    });
    await post('/accounting/vouchers', {
      ...req,
      narration: 'different',
    }).expect(409);
    const lines = (req as { lines: unknown[] }).lines;
    await post('/accounting/vouchers', {
      ...req,
      lines: [...lines].reverse(),
    }).expect(409); // line order is part of the request
  });

  it('posts exactly once under concurrent retries and issues consecutive numbers under concurrent posts', async () => {
    const same = body();
    const results = await Promise.all(
      Array.from({ length: 8 }, () => post('/accounting/vouchers', same)),
    );
    expect(results.every((r) => r.status === 201)).toBe(true);
    expect(new Set(results.map((r) => r.body.id)).size).toBe(1);
    expect(results.filter((r) => !r.body.replayed)).toHaveLength(1);

    const before = (
      await get(
        '/accounting/vouchers?limit=1&sortBy=createdAt&sortDir=desc',
      ).expect(200)
    ).body.total as number;
    const many = await Promise.all(
      Array.from({ length: 10 }, () =>
        post('/accounting/vouchers', body({ voucherDate: '2026-07-01' })),
      ),
    );
    expect(many.every((r) => r.status === 201)).toBe(true);
    const numbers = many
      .map((r) => r.body.numberValue as string)
      .map(Number)
      .sort((a, b) => a - b);
    expect(numbers[9] - numbers[0]).toBe(9);
    expect(new Set(numbers).size).toBe(10);
    expect(
      (await get('/accounting/vouchers?limit=1').expect(200)).body.total,
    ).toBe(before + 10);
  });

  it('validates the request, including nested lines', async () => {
    const line = (o: object) => ({
      ledgerId: suspense,
      side: 'debit',
      minor: '100',
      ...o,
    });
    const credit = { ledgerId: roundOff, side: 'credit', minor: '100' };
    await post('/accounting/vouchers', body({ lines: [line({})] })).expect(400); // one line
    await post(
      '/accounting/vouchers',
      body({ lines: [line({}), { ...credit, minor: '99' }] }),
    ).expect(400); // unbalanced
    await post(
      '/accounting/vouchers',
      body({ lines: [line({}), line({})] }),
    ).expect(400); // one-sided
    for (const minor of [
      '0',
      '-5',
      '1.5',
      '01',
      '',
      'abc',
      '1e3',
      '99999999999999999999',
    ]) {
      await post(
        '/accounting/vouchers',
        body({ lines: [line({ minor }), { ...credit, minor }] }),
      ).expect(400);
    }
    await post(
      '/accounting/vouchers',
      body({ lines: [line({ extra: 1 }), credit] }),
    ).expect(400); // unknown field inside a line
    await post(
      '/accounting/vouchers',
      body({ lines: [line({ side: 'both' }), credit] }),
    ).expect(400);
    await post(
      '/accounting/vouchers',
      body({ lines: [line({ ledgerId: 'nope' }), credit] }),
    ).expect(400);
    await post(
      '/accounting/vouchers',
      body({ voucherDate: '2026-02-30' }),
    ).expect(400);
    await post(
      '/accounting/vouchers',
      body({ idempotencyKey: 'short' }),
    ).expect(400);
    await post(
      '/accounting/vouchers',
      body({ lines: [line({ ledgerId: randomUUID() }), credit] }),
    ).expect(404);
    await post(
      '/accounting/vouchers',
      body({ voucherTypeId: randomUUID() }),
    ).expect(404);
  });

  it('posts a ten-line voucher and keeps amounts beyond 2^53 exact', async () => {
    const lines = [
      ...Array.from({ length: 9 }, () => ({
        ledgerId: suspense,
        side: 'debit',
        minor: '1000',
      })),
      { ledgerId: roundOff, side: 'credit', minor: '9000' },
    ];
    expect(
      (await post('/accounting/vouchers', body({ lines })).expect(201)).body
        .totalMinor,
    ).toBe('9000');
    const big = '9007199254740993';
    const res = await post(
      '/accounting/vouchers',
      body({
        lines: [
          { ledgerId: suspense, side: 'debit', minor: big },
          { ledgerId: roundOff, side: 'credit', minor: big },
        ],
      }),
    ).expect(201);
    expect(res.body.totalMinor).toBe(big);
    expect(
      (await get(`/accounting/vouchers/${res.body.id}`).expect(200)).body
        .lines[0].debitMinor,
    ).toBe(big);
  });

  it('checks the series against the voucher type', async () => {
    const pv = (
      await get('/accounting/voucher-types?search=PV').expect(200)
    ).body.rows.find((t: { code: string }) => t.code === 'PV');
    const pvSeries = (await get(`/accounting/series?search=PV`).expect(200))
      .body.rows[0];
    await post('/accounting/vouchers', body({ seriesId: pvSeries.id })).expect(
      400,
    ); // PV series on a JV voucher
    expect(
      (
        await post(
          '/accounting/vouchers',
          body({ voucherTypeId: pv.id, seriesId: pvSeries.id }),
        ).expect(201)
      ).body.number,
    ).toMatch(/^PV\//);
    await patch(`/accounting/voucher-types/${pv.id}`, {
      isActive: false,
    }).expect(200);
    await post('/accounting/vouchers', body({ voucherTypeId: pv.id })).expect(
      400,
    );
  });

  it('reverses a voucher once, replays a retry, and refuses to reverse a reversal', async () => {
    const original = (await post('/accounting/vouchers', body()).expect(201))
      .body;
    const k = key();
    const rev = (
      await post(`/accounting/vouchers/${original.id}/reverse`, {
        idempotencyKey: k,
      }).expect(201)
    ).body;
    expect(rev).toMatchObject({
      reversalOfId: original.id,
      totalMinor: original.totalMinor,
    });
    expect(rev.lines.map((l: { debitMinor: string }) => l.debitMinor)).toEqual([
      '0',
      '10000',
    ]); // sides swapped
    expect(rev.narration).toBe(`Reversal of ${original.number}`);
    const retry = (
      await post(`/accounting/vouchers/${original.id}/reverse`, {
        idempotencyKey: k,
      }).expect(201)
    ).body;
    expect(retry).toMatchObject({ id: rev.id, replayed: true });
    await post(`/accounting/vouchers/${original.id}/reverse`, {
      idempotencyKey: key(),
    }).expect(409);
    await post(`/accounting/vouchers/${rev.id}/reverse`, {
      idempotencyKey: key(),
    }).expect(409);
    await post(`/accounting/vouchers/${randomUUID()}/reverse`, {
      idempotencyKey: key(),
    }).expect(404);
    const events = await raw(
      sql`SELECT event_type FROM event_outbox WHERE event_type = 'accounting.voucher.reversed'`,
    );
    expect(events.rows.length).toBeGreaterThanOrEqual(1);
  });

  it('refuses a reversal dated before the voucher it reverses', async () => {
    const original = (await post('/accounting/vouchers', body()).expect(201))
      .body;
    await post(`/accounting/vouchers/${original.id}/reverse`, {
      idempotencyKey: key(),
      voucherDate: '2026-05-31',
    }).expect(400);
  });

  it('replays a reversal retry even when the date differs, and can reverse under a deactivated type', async () => {
    const original = (await post('/accounting/vouchers', body()).expect(201))
      .body;
    const k = key();
    const rev = (
      await post(`/accounting/vouchers/${original.id}/reverse`, {
        idempotencyKey: k,
        voucherDate: '2026-06-02',
      }).expect(201)
    ).body;
    const retry = (
      await post(`/accounting/vouchers/${original.id}/reverse`, {
        idempotencyKey: k,
        voucherDate: '2026-06-09',
      }).expect(201)
    ).body;
    expect(retry).toMatchObject({
      id: rev.id,
      replayed: true,
      voucherDate: '2026-06-02',
    });

    const rv = (
      await get('/accounting/voucher-types?search=RV').expect(200)
    ).body.rows.find((t: { code: string }) => t.code === 'RV');
    const posted = (
      await post('/accounting/vouchers', body({ voucherTypeId: rv.id })).expect(
        201,
      )
    ).body;
    await patch(`/accounting/voucher-types/${rv.id}`, {
      isActive: false,
    }).expect(200);
    await post('/accounting/vouchers', body({ voucherTypeId: rv.id })).expect(
      400,
    ); // new vouchers are refused
    await post(`/accounting/vouchers/${posted.id}/reverse`, {
      idempotencyKey: key(),
    }).expect(201); // corrections are not
  });

  it('blocks reclassifying a ledger that has postings', async () => {
    const l = (
      await post('/accounting/ledgers', {
        name: 'Petty cash',
        code: 'PETTY',
        nature: 'asset',
        groupId: (await get('/accounting/groups?search=Cash').expect(200)).body
          .rows[0].id,
      }).expect(201)
    ).body;
    await patch(`/accounting/ledgers/${l.id}`, { isContra: true }).expect(200); // no postings yet
    await patch(`/accounting/ledgers/${l.id}`, { isContra: false }).expect(200);
    await post(
      '/accounting/vouchers',
      body({
        lines: [
          { ledgerId: l.id, side: 'debit', minor: '500' },
          { ledgerId: roundOff, side: 'credit', minor: '500' },
        ],
      }),
    ).expect(201);
    await patch(`/accounting/ledgers/${l.id}`, { isContra: true }).expect(409);
    await patch(`/accounting/ledgers/${l.id}`, {
      name: 'Petty cash box',
    }).expect(200); // renaming is fine
  });

  describe('database-level guarantees (bypassing the service)', () => {
    let voucherId: string;
    beforeAll(async () => {
      voucherId = (await post('/accounting/vouchers', body()).expect(201)).body
        .id;
    });

    it.each([
      [
        'UPDATE a voucher',
        (id: string) =>
          sql`UPDATE ac_vouchers SET narration = 'x' WHERE id = ${id}`,
      ],
      [
        'DELETE a voucher',
        (id: string) => sql`DELETE FROM ac_vouchers WHERE id = ${id}`,
      ],
      [
        'UPDATE a line',
        (id: string) =>
          sql`UPDATE ac_voucher_lines SET narration = 'x' WHERE voucher_id = ${id}`,
      ],
      [
        'DELETE a line',
        (id: string) =>
          sql`DELETE FROM ac_voucher_lines WHERE voucher_id = ${id}`,
      ],
      ['TRUNCATE vouchers', () => sql`TRUNCATE ac_vouchers CASCADE`],
      ['TRUNCATE lines', () => sql`TRUNCATE ac_voucher_lines`],
    ])('rejects %s', async (_name, statement) => {
      // Once bills reference the lines, Postgres itself refuses to TRUNCATE them (before our trigger runs);
      // either way the statement is rejected.
      await expect(raw(statement(voucherId))).rejects.toThrow(
        /immutable|cannot truncate a table referenced in a foreign key/,
      );
    });

    it('rejects TRUNCATE ... CASCADE on lines through the trigger, not only the foreign key', async () => {
      await expect(raw(sql`TRUNCATE ac_voucher_lines CASCADE`)).rejects.toThrow(
        /immutable/,
      );
    });

    const header = (
      id: string,
      total: number,
    ) => sql`INSERT INTO ac_vouchers (id, voucher_type_id, series_id, number_value, number, voucher_date, currency, total_minor, idempotency_key, request_hash)
      SELECT ${id}::uuid, voucher_type_id, series_id, 900000 + floor(random() * 90000)::bigint, 'X', voucher_date, 'INR', ${total}, ${key()}, repeat('0', 64) FROM ac_vouchers LIMIT 1`;
    const line = (
      id: string,
      side: 'debit' | 'credit',
      minor: number,
      cur = 'INR',
    ) => sql`INSERT INTO ac_voucher_lines (voucher_id, line_no, ledger_id, debit_minor, credit_minor, currency)
      VALUES (${id}::uuid, ${side === 'debit' ? 1 : 2}, ${suspense}::uuid, ${side === 'debit' ? minor : 0}, ${side === 'credit' ? minor : 0}, ${cur})`;

    it('rejects a header with no lines, at commit', async () => {
      await expect(
        dbRun((db) =>
          db.transaction(async (tx) => {
            await tx.execute(header(randomUUID(), 100));
          }),
        ),
      ).rejects.toThrow(/not balanced/);
    });

    it('rejects unbalanced lines, a wrong header total and mixed currencies, at commit', async () => {
      const run = (
        id: string,
        total: number,
        a: number,
        b: number,
        cur = 'INR',
      ) =>
        dbRun((db) =>
          db.transaction(async (tx) => {
            await tx.execute(header(id, total));
            await tx.execute(line(id, 'debit', a));
            await tx.execute(line(id, 'credit', b, cur));
          }),
        );
      await expect(run(randomUUID(), 100, 100, 99)).rejects.toThrow(
        /not balanced/,
      );
      await expect(run(randomUUID(), 150, 100, 100)).rejects.toThrow(
        /not balanced/,
      );
      await expect(run(randomUUID(), 100, 100, 100, 'USD')).rejects.toThrow(
        /mixes currencies/,
      );
      await run(randomUUID(), 100, 100, 100); // control: a balanced raw insert is accepted
    });

    it('rejects a line with both sides or neither, and a voucher in another currency', async () => {
      await expect(
        raw(
          sql`INSERT INTO ac_voucher_lines (voucher_id, line_no, ledger_id, debit_minor, credit_minor, currency) VALUES (${voucherId}::uuid, 9, ${suspense}::uuid, 5, 5, 'INR')`,
        ),
      ).rejects.toThrow();
      await expect(
        raw(
          sql`INSERT INTO ac_voucher_lines (voucher_id, line_no, ledger_id, debit_minor, credit_minor, currency) VALUES (${voucherId}::uuid, 9, ${suspense}::uuid, 0, 0, 'INR')`,
        ),
      ).rejects.toThrow();
      await expect(
        raw(sql`INSERT INTO ac_vouchers (voucher_type_id, series_id, number_value, number, voucher_date, currency, total_minor, idempotency_key, request_hash)
          SELECT voucher_type_id, series_id, 800001, 'Y', voucher_date, 'USD', 1, ${key()}, repeat('0', 64) FROM ac_vouchers LIMIT 1`),
      ).rejects.toThrow(/differs from the base currency/);
    });

    it('locks the base currency once a voucher exists', async () => {
      await put('/accounting/settings/base-currency', {
        currency: 'USD',
      }).expect(400);
      expect(
        (await get('/accounting/settings').expect(200)).body.baseCurrency,
      ).toBe('INR');
      await put('/accounting/settings/base-currency', {
        currency: 'INR',
      }).expect(200); // same value is fine
    });

    it('keeps a ledger that has postings from being deleted', async () => {
      await auth(api().delete(`/api/v1/accounting/ledgers/${suspense}`)).expect(
        409,
      ); // system ledger
      const used = (await get('/accounting/ledgers?search=PETTY').expect(200))
        .body.rows[0];
      await auth(api().delete(`/api/v1/accounting/ledgers/${used.id}`)).expect(
        409,
      ); // FK from voucher lines
    });
  });

  it('exposes no update or delete route for vouchers', async () => {
    const id = (await post('/accounting/vouchers', body()).expect(201)).body.id;
    await patch(`/accounting/vouchers/${id}`, { narration: 'x' }).expect(404);
    await auth(api().delete(`/api/v1/accounting/vouchers/${id}`)).expect(404);
    await auth(api().put(`/api/v1/accounting/vouchers/${id}`))
      .send({})
      .expect(404);
    void cash;
  });
});
