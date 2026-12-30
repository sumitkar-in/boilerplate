import { fromJobTenant } from '../src/modules/accounting/jobs/job-tenant';
import { DraftImportService } from '../src/modules/accounting/draft-import.service';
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
import { drainEvents } from './utils/drain-events';

describe('Accounting voucher drafts (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let other: TestTenant;
  let token: string;
  let otherToken: string;
  let typeId: string;
  let salesTypeId: string;
  let debit: string;
  let credit: string;
  const api = () => request(app.getHttpServer());
  const as = (t: string) => ({
    get: (url: string) =>
      api().get(`/api/v1${url}`).set('Authorization', `Bearer ${t}`),
    post: (url: string, body: object = {}) =>
      api()
        .post(`/api/v1${url}`)
        .set('Authorization', `Bearer ${t}`)
        .send(body),
    put: (url: string, body: object) =>
      api().put(`/api/v1${url}`).set('Authorization', `Bearer ${t}`).send(body),
  });
  const login = async (who: TestTenant) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', who.slug)
        .send({ email: who.ownerEmail, password: who.ownerPassword })
        .expect(201)
    ).body.accessToken as string;

  const body = (over: Record<string, unknown> = {}, minor = '10000') => ({
    voucherTypeId: typeId,
    voucherDate: '2026-06-01',
    currency: 'INR',
    narration: 'draft',
    lines: [
      { ledgerId: debit, side: 'debit', minor },
      { ledgerId: credit, side: 'credit', minor },
    ],
    ...over,
  });
  const create = async (over: Record<string, unknown> = {}) =>
    (await as(token).post('/accounting/voucher-drafts', body(over)).expect(201))
      .body as { id: string };
  const voucherCount = async () =>
    (await as(token).get('/accounting/vouchers').expect(200)).body
      .total as number;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['accounting', 'people', 'employees', 'departments'],
    });
    other = await provisionTestTenant({ features: ['accounting'] });
    token = await login(tenant);
    otherToken = await login(other);
    const me = as(token);
    await me.post('/accounting/chart/seed-default').expect(201);
    await me.post('/accounting/voucher-types/seed-default').expect(201);
    await me
      .put('/accounting/settings/base-currency', { currency: 'INR' })
      .expect(200);
    const types = (await me.get('/accounting/voucher-types?limit=50')).body
      .rows as Array<{ id: string; code: string }>;
    typeId = types.find((t) => t.code === 'JV')!.id;
    salesTypeId = types.find((t) => t.code === 'SI')!.id;
    const ledgers = (await me.get('/accounting/ledgers?search=SYS-&limit=50'))
      .body.rows as Array<{ id: string; code: string }>;
    debit = ledgers.find((l) => l.code === 'SYS-SUSPENSE')!.id;
    credit = ledgers.find((l) => l.code === 'SYS-ROUND-OFF')!.id;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await teardownTestTenant(other);
    await app.close();
  });

  it('saves a draft without touching the books, then posts it once', async () => {
    const before = await voucherCount();
    const draft = await create();
    expect(await voucherCount()).toBe(before);

    const first = await as(token)
      .post(`/accounting/voucher-drafts/${draft.id}/post`)
      .expect(200);
    expect(first.body).toMatchObject({ status: 'posted', totalMinor: '10000' });
    const again = await as(token)
      .post(`/accounting/voucher-drafts/${draft.id}/post`)
      .expect(200);
    expect(again.body.voucherId).toBe(first.body.voucherId);
    expect(await voucherCount()).toBe(before + 1);
    const voucher = await as(token)
      .get(`/accounting/vouchers/${first.body.voucherId}`)
      .expect(200);
    expect(voucher.body).toMatchObject({
      sourceType: 'accounting.voucher-draft',
      sourceId: draft.id,
    });
  });

  it('lets an unbalanced draft be saved and fixed, but not posted', async () => {
    const draft = await create({
      lines: [
        { ledgerId: debit, side: 'debit', minor: '500' },
        { ledgerId: credit, side: 'credit', minor: '400' },
      ],
    });
    await as(token)
      .post(`/accounting/voucher-drafts/${draft.id}/post`)
      .expect(400);
    await as(token)
      .put(`/accounting/voucher-drafts/${draft.id}`, body({}, '500'))
      .expect(200);
    await as(token)
      .post(`/accounting/voucher-drafts/${draft.id}/post`)
      .expect(200);
  });

  it('freezes posted and cancelled drafts', async () => {
    const posted = await create();
    await as(token)
      .post(`/accounting/voucher-drafts/${posted.id}/post`)
      .expect(200);
    await as(token)
      .put(`/accounting/voucher-drafts/${posted.id}`, body())
      .expect(409);
    await as(token)
      .post(`/accounting/voucher-drafts/${posted.id}/cancel`)
      .expect(409);

    const dropped = await create();
    await as(token)
      .post(`/accounting/voucher-drafts/${dropped.id}/cancel`)
      .expect(200);
    await as(token)
      .post(`/accounting/voucher-drafts/${dropped.id}/post`)
      .expect(409);
    const db = app.get(TenantDbService);
    await expect(
      db.withTenantDb(
        { id: tenant.tenantId, schemaName: tenant.schemaName },
        (d) =>
          d.execute(
            sql`UPDATE ac_voucher_drafts SET status = 'draft' WHERE id = ${dropped.id}::uuid`,
          ),
      ),
    ).rejects.toThrow();
  });

  it('refuses kinds that have their own documents', async () => {
    await as(token)
      .post('/accounting/voucher-drafts', body({ voucherTypeId: salesTypeId }))
      .expect(400);
    // The key is made by the server, so a client cannot send one.
    await as(token)
      .post('/accounting/voucher-drafts', body({ idempotencyKey: 'mine-1234' }))
      .expect(400);
    await as(token)
      .post('/accounting/voucher-drafts', body({ voucherTypeId: randomUUID() }))
      .expect(404);
  });

  describe('with approval on', () => {
    let checker: string;
    let member: string;
    const addUser = async (role: string) => {
      const email = `${role}-${tenant.slug}@e2e.test`;
      const password = 'E2eUserPassw0rd!';
      await as(token)
        .post('/auth/users', { email, role, password })
        .expect(201);
      return (
        await api()
          .post('/api/v1/auth/login')
          .set('x-tenant-id', tenant.slug)
          .send({ email, password })
          .expect(201)
      ).body.accessToken as string;
    };
    const read = async (id: string, t = token) =>
      (await as(t).get(`/accounting/voucher-drafts/${id}`).expect(200)).body;
    const submit = async (over: Record<string, unknown> = {}) => {
      const draft = await create(over);
      const res = await as(token)
        .post(`/accounting/voucher-drafts/${draft.id}/submit`)
        .expect(200);
      return {
        id: draft.id,
        request: res.body.approvalRequestId as string,
      };
    };
    const decide = (
      requestId: string,
      decision: 'approve' | 'reject',
      t = checker,
    ) =>
      as(t).post(`/approvals/requests/${requestId}/${decision}`, {
        note: 'checked',
      });

    beforeAll(async () => {
      checker = await addUser('admin');
      member = await addUser('member');
      await as(token)
        .put('/accounting/settings/draft-approval', { kinds: ['journal'] })
        .expect(200);
    });

    it('cannot be bypassed by posting directly', async () => {
      const draft = await create();
      await as(token)
        .post(`/accounting/voucher-drafts/${draft.id}/post`)
        .expect(409);
      await as(token)
        .post('/accounting/vouchers', {
          ...body(),
          idempotencyKey: randomUUID(),
        })
        .expect(409);
      await as(token)
        .post('/accounting/vouchers', {
          ...body({ voucherTypeId: salesTypeId }),
          idempotencyKey: randomUUID(),
        })
        .expect(409);
    });

    it('posts once, after a second person approves', async () => {
      const before = await voucherCount();
      const { id, request: requestId } = await submit();
      await as(token)
        .put(`/accounting/voucher-drafts/${id}`, body())
        .expect(409);
      await decide(requestId, 'approve', token).expect(403);
      await decide(requestId, 'approve', member).expect(403);
      expect((await read(id, checker)).canDecide).toBe(true);
      expect((await read(id)).canDecide).toBe(false);
      await decide(requestId, 'approve').expect(200);
      await drainEvents(app, tenant);
      await drainEvents(app, tenant);
      const done = await read(id);
      expect(done.status).toBe('posted');
      expect(done.history.map((h: { action: string }) => h.action)).toEqual([
        'approve',
      ]);
      expect(await voucherCount()).toBe(before + 1);
    });

    it('returns a rejected draft with the note, to be edited and resubmitted', async () => {
      const { id, request: first } = await submit();
      await decide(first, 'reject').expect(200);
      await drainEvents(app, tenant);
      expect(await read(id)).toMatchObject({
        status: 'rejected',
        failureReason: 'checked',
      });
      // Only the creator may change it, or someone could approve their own change.
      await as(checker)
        .put(`/accounting/voucher-drafts/${id}`, body())
        .expect(403);
      await as(token)
        .put(`/accounting/voucher-drafts/${id}`, body({}, '700'))
        .expect(200);
      await as(token)
        .post(`/accounting/voucher-drafts/${id}/submit`)
        .expect(200);
      expect((await read(id)).status).toBe('submitted');
    });

    it('ignores a decision whose draft was cancelled before the worker ran', async () => {
      const before = await voucherCount();
      const { id, request: requestId } = await submit();
      await decide(requestId, 'approve').expect(200);
      await as(token)
        .post(`/accounting/voucher-drafts/${id}/cancel`)
        .expect(200);
      await drainEvents(app, tenant);
      expect((await read(id)).status).toBe('cancelled');
      expect(await voucherCount()).toBe(before);
    });

    it('marks an approval the books refuse as failed, and lets it be fixed', async () => {
      const before = await voucherCount();
      const { id, request: requestId } = await submit({
        voucherDate: '2025-01-15',
      });
      await as(token)
        .put('/accounting/periods/lock', { lockedThrough: '2025-01-31' })
        .expect(200);
      await decide(requestId, 'approve').expect(200);
      await drainEvents(app, tenant);
      const failed = await read(id);
      expect(failed.status).toBe('failed');
      expect(failed.failureReason).toContain('locked');
      expect(await voucherCount()).toBe(before);
      await as(token)
        .put(`/accounting/voucher-drafts/${id}`, body())
        .expect(200);
      expect((await read(id)).status).toBe('draft');
    });

    it('books a paid expense only on credit while payments need approval', async () => {
      await as(token)
        .put('/accounting/settings/draft-approval', {
          kinds: ['journal', 'payment'],
        })
        .expect(200);
      await as(token)
        .post('/accounting/expenses', {
          date: '2026-06-01',
          currency: 'INR',
          paidFromLedgerId: debit,
          items: [{ ledgerId: credit, amountMinor: '100' }],
          idempotencyKey: randomUUID(),
        })
        .expect(409);
    });

    it('lets a stand-in approve from the approval centre, by a department chain', async () => {
      const me = (t: string) =>
        (
          JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString()) as {
            sub: string;
          }
        ).sub;
      const department = (
        await as(token).post('/departments', { name: 'Books' }).expect(201)
      ).body.id as string;
      const employee = (
        await as(token)
          .post('/employees', {
            name: 'Owner',
            phone: '+15550007111',
            email: tenant.ownerEmail,
            departmentId: department,
          })
          .expect(201)
      ).body.id as string;
      await as(token)
        .put(`/people/profiles/${employee}/user-link`, { userId: me(token) })
        .expect(200);
      const chain = (
        await as(token)
          .post('/approvals/chains', {
            subject: 'accounting.voucher-draft',
            name: 'Books department',
            priority: 10,
            conditions: [
              { field: 'departmentId', op: 'eq', value: department },
            ],
            steps: [{ approver: { type: 'user', userId: me(checker) } }],
          })
          .expect(201)
      ).body.id as string;

      const { id, request: requestId } = await submit();
      const asked = await as(checker)
        .get(`/approvals/requests/${requestId}`)
        .expect(200);
      expect(asked.body.chainId).toBe(chain);
      await decide(requestId, 'approve', member).expect(403);

      await as(checker)
        .post('/approvals/delegations', {
          toEmail: `member-${tenant.slug}@e2e.test`,
          startsAt: new Date(Date.now() - 3_600_000).toISOString(),
          endsAt: new Date(Date.now() + 3_600_000).toISOString(),
        })
        .expect(201);
      const centre = await as(member).get('/accounting/approvals').expect(200);
      expect(centre.body).toContainEqual(
        expect.objectContaining({ id, canDecide: true }),
      );
      await decide(requestId, 'approve', member).expect(200);
      await drainEvents(app, tenant);
      expect((await read(id)).status).toBe('posted');
    });

    it('needs a second person to switch approval off', async () => {
      const asked = await as(token)
        .put('/accounting/settings/draft-approval', { kinds: [] })
        .expect(200);
      expect(asked.body.kinds).toEqual(['journal', 'payment']);
      const requestId = asked.body.pending.requestId as string;
      await decide(requestId, 'approve', token).expect(403);
      await decide(requestId, 'approve').expect(200);
      await drainEvents(app, tenant);
      const after = await as(token)
        .get('/accounting/settings/draft-approval')
        .expect(200);
      expect(after.body).toEqual({ kinds: [], pending: null });
    });
  });

  it('hides drafts of branches a user is not assigned to', async () => {
    const owner = as(token);
    const branch = async (code: string) =>
      (await owner.post('/org/branches', { code, name: code }).expect(201)).body
        .id as string;
    const mine = await branch('A');
    const theirs = await branch('B');
    const email = `limited-${tenant.slug}@e2e.test`;
    const password = 'E2eUserPassw0rd!';
    await owner
      .post('/auth/users', { email, role: 'member', password })
      .expect(201);
    const limited = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body as { accessToken: string };
    const claims = JSON.parse(
      Buffer.from(limited.accessToken.split('.')[1], 'base64url').toString(),
    ) as { sub?: string; userId?: string };
    const userId = claims.sub ?? claims.userId;
    await owner
      .put(`/org/users/${userId}/branches`, { branchIds: [mine] })
      .expect(200);

    const hidden = await create({ branchId: theirs });
    const member = as(limited.accessToken);
    await member.get(`/accounting/voucher-drafts/${hidden.id}`).expect(404);
    await member
      .post(`/accounting/voucher-drafts/${hidden.id}/cancel`)
      .expect(404);
    const listed = (await member.get('/accounting/voucher-drafts').expect(200))
      .body.rows as Array<{ id: string }>;
    expect(listed.map((r) => r.id)).not.toContain(hidden.id);
    await member
      .post('/accounting/voucher-drafts', body({ branchId: theirs }))
      .expect(403);
    await member.post('/accounting/voucher-drafts', body()).expect(403);
    await member
      .post('/accounting/voucher-drafts', body({ branchId: mine }))
      .expect(201);
  });

  describe('supporting documents', () => {
    const pdf = Buffer.from('%PDF-1.7\nreceipt');
    const attach = (
      subjectId: string,
      content = pdf,
      t = token,
      subjectType = 'voucher-draft',
    ) =>
      api()
        .post(
          `/api/v1/accounting/attachments?subjectType=${subjectType}&subjectId=${subjectId}`,
        )
        .set('Authorization', `Bearer ${t}`)
        .attach('file', content, 'bill.pdf');
    const list = async (subjectId: string, subjectType = 'voucher-draft') =>
      (
        await as(token)
          .get(
            `/accounting/attachments?subjectType=${subjectType}&subjectId=${subjectId}`,
          )
          .expect(200)
      ).body as Array<{ id: string; storageKey?: string; mimeType: string }>;

    it('keeps the files with the draft and then the voucher', async () => {
      const draft = await create();
      const added = await attach(draft.id).expect(201);
      expect(added.body).toMatchObject({ mimeType: 'application/pdf' });
      expect(added.body.storageKey).toBeUndefined();
      const file = await as(token)
        .get(`/accounting/attachments/${added.body.id}/download`)
        .expect(200);
      expect(file.headers['content-disposition']).toContain('attachment');

      const posted = await as(token)
        .post(`/accounting/voucher-drafts/${draft.id}/post`)
        .expect(200);
      expect(await list(posted.body.voucherId, 'voucher')).toHaveLength(1);
      await api()
        .delete(`/api/v1/accounting/attachments/${added.body.id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(409);
      const db = app.get(TenantDbService);
      await expect(
        db.withTenantDb(
          { id: tenant.tenantId, schemaName: tenant.schemaName },
          (d) => d.execute(sql`DELETE FROM ac_attachments`),
        ),
      ).rejects.toThrow();
    });

    it('removes a file only while the draft can be edited', async () => {
      const draft = await create();
      const added = await attach(draft.id).expect(201);
      await api()
        .delete(`/api/v1/accounting/attachments/${added.body.id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(await list(draft.id)).toEqual([]);
    });

    it('refuses other content, other tenants and too much', async () => {
      const draft = await create();
      await attach(draft.id, Buffer.from('<script>alert(1)</script>')).expect(
        400,
      );
      await attach(draft.id, Buffer.alloc(6 * 1024 * 1024, '%')).expect(413);
      await attach(draft.id, pdf, otherToken).expect(404);
      const added = await attach(draft.id).expect(201);
      await as(otherToken)
        .get(`/accounting/attachments/${added.body.id}/download`)
        .expect(404);
    });
  });

  it('acts on several drafts and reports each one', async () => {
    const first = await create();
    const second = await create();
    const missing = '00000000-0000-4000-8000-000000000009';
    const res = await as(token)
      .post('/accounting/voucher-drafts/bulk')
      .send({ action: 'post', ids: [first.id, missing, second.id] })
      .expect(200);
    expect(res.body.results.map((r: { ok: boolean }) => r.ok)).toEqual([
      true,
      false,
      true,
    ]);
    await as(otherToken)
      .post('/accounting/voucher-drafts/bulk')
      .send({ action: 'cancel', ids: [first.id] })
      .expect(200)
      .expect((r) => expect(r.body.results[0].ok).toBe(false));
    await as(token)
      .post('/accounting/voucher-drafts/bulk')
      .send({ action: 'post', ids: [] })
      .expect(400);
  });

  it('keeps comments and tells the history of a draft and its voucher', async () => {
    const draft = await create();
    const subject = { subjectType: 'voucher-draft', subjectId: draft.id };
    await as(token)
      .post('/accounting/activity/comments')
      .send({ ...subject, body: '  Checked against the bill  ' })
      .expect(201);
    await as(token)
      .post('/accounting/activity/comments')
      .send({ ...subject, body: '   ' })
      .expect(400);
    await as(otherToken)
      .post('/accounting/activity/comments')
      .send({ ...subject, body: 'x' })
      .expect(404);
    await as(otherToken)
      .get(
        `/accounting/activity?subjectType=voucher-draft&subjectId=${draft.id}`,
      )
      .expect(404);
    const posted = await as(token)
      .post(`/accounting/voucher-drafts/${draft.id}/post`)
      .expect(200);
    const res = await as(token)
      .get(
        `/accounting/activity?subjectType=voucher&subjectId=${posted.body.voucherId}`,
      )
      .expect(200);
    expect(res.body.map((x: { type: string }) => x.type)).toEqual([
      'created',
      'comment',
      'posted',
    ]);
    expect(res.body[1].text).toBe('Checked against the bill');
    expect(res.body[1].actorName).toBeTruthy();
  });

  it('keeps a reference, limits how far back an entry may go, and imports drafts once', async () => {
    const posted = await as(token)
      .post('/accounting/vouchers', {
        ...body({ reference: 'BILL-7' }),
        idempotencyKey: randomUUID(),
      })
      .expect(201);
    expect(posted.body.reference).toBe('BILL-7');

    await as(token)
      .put('/accounting/settings/backdating', { days: 3 })
      .expect(200);
    await as(token)
      .post('/accounting/vouchers', {
        ...body({ voucherDate: '2020-01-01' }),
        idempotencyKey: randomUUID(),
      })
      .expect(400);
    // A reversal dated by hand is held to the same limit; one dated today is not.
    await as(token)
      .post(`/accounting/vouchers/${posted.body.id}/reverse`, {
        voucherDate: posted.body.voucherDate,
        idempotencyKey: randomUUID(),
      })
      .expect(400);
    await as(token)
      .put('/accounting/settings/backdating', { days: null })
      .expect(200);

    // The same context the worker builds from a job.
    const ctx = fromJobTenant({
      tenantId: tenant.tenantId,
      tenantSlug: tenant.slug,
      schemaName: tenant.schemaName,
      userId: '00000000-0000-4000-8000-000000000001',
      allBranches: true,
    });
    const row = (line: number, raw: Record<string, string>) => ({ line, raw });
    const head = { reference: 'IMP-1', date: '2026-06-01', type: 'JV' };
    const rows = [
      row(2, { ...head, ledger: 'SYS-SUSPENSE', debit: '12.50' }),
      row(3, { ...head, ledger: 'SYS-ROUND-OFF', credit: '12.50' }),
      row(4, { ...head, reference: 'BILL-7', ledger: 'x', debit: '1' }),
    ];
    const importer = app.get(DraftImportService, { strict: false });
    expect(await importer.import(ctx, rows)).toMatchObject({
      created: 1,
      existing: 1,
      errors: [],
    });
    expect(await importer.import(ctx, rows)).toMatchObject({
      created: 0,
      existing: 2,
    });
  });

  it('lists vouchers and drafts together, each once', async () => {
    const draft = await create({ narration: 'listed-draft' });
    const posted = await create({ narration: 'listed-posted' });
    await as(token)
      .post(`/accounting/voucher-drafts/${posted.id}/post`)
      .expect(200);
    const find = async (query: string) =>
      (await as(token).get(`/accounting/vouchers/list?${query}`).expect(200))
        .body as { total: number; rows: Array<Record<string, string>> };
    const both = await find('search=listed-');
    expect(both.total).toBe(2);
    expect(both.rows.map((r) => `${r.source}:${r.status}`).sort()).toEqual([
      'draft:draft',
      'voucher:posted',
    ]);
    const only = await find('search=listed-&status=draft');
    expect(only.rows.map((r) => r.id)).toEqual([draft.id]);
    const theirs = await as(otherToken)
      .get('/accounting/vouchers/list?search=listed-')
      .expect(200);
    expect(theirs.body.total).toBe(0);
  });

  it('keeps one tenant out of another', async () => {
    const draft = await create();
    await as(otherToken)
      .get(`/accounting/voucher-drafts/${draft.id}`)
      .expect(404);
    await as(otherToken)
      .post(`/accounting/voucher-drafts/${draft.id}/post`)
      .expect(404);
  });
});
