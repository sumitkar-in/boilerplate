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

describe('Accounting parties (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let memberToken: string;
  let tenantDb: TenantDbService;
  const api = () => request(app.getHttpServer());
  const raw = (q: ReturnType<typeof sql>) =>
    tenantDb
      .withTenantDb(
        { id: tenant.tenantId, schemaName: tenant.schemaName },
        (db) => db.execute(q),
      )
      .catch((e: { message: string; cause?: { message?: string } }) => {
        throw new Error(e.cause?.message ?? e.message);
      });
  const get = (url: string) =>
    api().get(`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  const post = (url: string, body: object = {}) =>
    api()
      .post(`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const patch = (url: string, body: object) =>
    api()
      .patch(`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const del = (url: string) =>
    api().delete(`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  const ledgerByCode = async (code: string) =>
    (
      await get(
        `/accounting/ledgers?search=${encodeURIComponent(code)}&limit=50`,
      ).expect(200)
    ).body.rows.find((l: { code: string }) => l.code === code);

  beforeAll(async () => {
    app = await createTestApp();
    tenantDb = app.get(TenantDbService);
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
    const email = `member-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email,
      role: 'member',
      password: 'E2eMemberPassw0rd!',
    }).expect(201);
    memberToken = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password: 'E2eMemberPassw0rd!' })
        .expect(201)
    ).body.accessToken;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('needs the default chart before a party can be created', async () => {
    const res = await post('/accounting/parties', {
      code: 'C001',
      name: 'Acme',
      kind: 'customer',
    }).expect(409);
    expect(JSON.stringify(res.body)).toMatch(/default chart/i);
    expect((await get('/accounting/parties').expect(200)).body.total).toBe(0); // rolled back, nothing half-created
  });

  it('creates sub-ledgers under the trade groups according to the kind', async () => {
    await post('/accounting/chart/seed-default').expect(201);
    const c = (
      await post('/accounting/parties', {
        code: 'C001',
        name: 'Acme Ltd',
        kind: 'customer',
        email: 'a@acme.test',
      }).expect(201)
    ).body;
    const v = (
      await post('/accounting/parties', {
        code: 'V001',
        name: 'Bolt Supplies',
        kind: 'vendor',
      }).expect(201)
    ).body;
    const b = (
      await post('/accounting/parties', {
        code: 'B001',
        name: 'Both Co',
        kind: 'both',
      }).expect(201)
    ).body;
    expect([c.receivableLedgerId !== null, c.payableLedgerId === null]).toEqual(
      [true, true],
    );
    expect([v.receivableLedgerId === null, v.payableLedgerId !== null]).toEqual(
      [true, true],
    );
    expect([b.receivableLedgerId !== null, b.payableLedgerId !== null]).toEqual(
      [true, true],
    );
    const r = await ledgerByCode('R-C001');
    expect(r).toMatchObject({
      name: 'Acme Ltd',
      nature: 'asset',
      isSystem: false,
    });
    expect(await ledgerByCode('P-V001')).toMatchObject({ nature: 'liability' });
    // the ledgers sit under the trade groups
    const tree = JSON.stringify(
      (await get('/accounting/chart/tree').expect(200)).body,
    );
    expect(tree).toContain('R-C001');
  });

  it('validates input, keeps codes unique case-insensitively and hides nothing it should not', async () => {
    await post('/accounting/parties', {
      code: 'c001',
      name: 'Dup',
      kind: 'customer',
    }).expect(409);
    await post('/accounting/parties', {
      code: 'bad code!',
      name: 'X',
      kind: 'customer',
    }).expect(400);
    await post('/accounting/parties', {
      code: 'K1',
      name: 'X',
      kind: 'neither',
    }).expect(400);
    await post('/accounting/parties', {
      code: 'K2',
      name: '',
      kind: 'customer',
    }).expect(400);
    await post('/accounting/parties', {
      code: 'K3',
      name: 'X',
      kind: 'customer',
      email: 'not-an-email',
    }).expect(400);
    await post('/accounting/parties', {
      code: 'K4',
      name: 'X',
      kind: 'customer',
      receivableLedgerId: randomUUID(),
    }).expect(400); // whitelisted away? forbidNonWhitelisted
  });

  it('renames the sub-ledgers with the party and fixes code and kind', async () => {
    const list = (await get('/accounting/parties?search=Acme').expect(200)).body
      .rows;
    const id = list[0].id;
    await patch(`/accounting/parties/${id}`, {
      name: 'Acme Holdings',
      phone: '+911234567890',
    }).expect(200);
    expect(await ledgerByCode('R-C001')).toMatchObject({
      name: 'Acme Holdings',
    });
    await patch(`/accounting/parties/${id}`, {
      code: 'ZZ',
      kind: 'vendor',
    }).expect(400); // not updatable: whitelist rejects
    expect(
      (await get(`/accounting/parties/${id}`).expect(200)).body,
    ).toMatchObject({ code: 'C001', kind: 'customer' });
    await patch(`/accounting/parties/${id}`, { isActive: false }).expect(200);
  });

  it('searches and pages on the server', async () => {
    const r = (await get('/accounting/parties?search=Bolt').expect(200)).body;
    expect(r.rows.map((p: { code: string }) => p.code)).toEqual(['V001']);
    expect(
      (await get('/accounting/parties?limit=1&offset=1').expect(200)).body.rows,
    ).toHaveLength(1);
  });

  it('deletes an unused party with its ledgers, but not one with postings', async () => {
    const both = (await get('/accounting/parties?search=B001').expect(200)).body
      .rows[0];
    await del(`/accounting/parties/${both.id}`).expect(200);
    expect(await ledgerByCode('R-B001')).toBeUndefined();
    await get(`/accounting/parties/${both.id}`).expect(404);

    // post to the vendor's payable ledger, then it can no longer be deleted
    await post('/accounting/voucher-types/seed-default').expect(201);
    await api()
      .put('/api/v1/accounting/settings/base-currency')
      .set('Authorization', `Bearer ${token}`)
      .send({ currency: 'INR' })
      .expect(200);
    const jv = (
      await get('/accounting/voucher-types?search=JV').expect(200)
    ).body.rows.find((t: { code: string }) => t.code === 'JV').id;
    const payable = await ledgerByCode('P-V001');
    const suspense = await ledgerByCode('SYS-SUSPENSE');
    await post('/accounting/vouchers', {
      voucherTypeId: jv,
      voucherDate: '2026-06-01',
      currency: 'INR',
      idempotencyKey: `k-${randomUUID()}`,
      lines: [
        { ledgerId: suspense.id, side: 'debit', minor: '500' },
        { ledgerId: payable.id, side: 'credit', minor: '500' },
      ],
    }).expect(201);
    const vendor = (await get('/accounting/parties?search=V001').expect(200))
      .body.rows[0];
    await del(`/accounting/parties/${vendor.id}`).expect(409);
    await patch(`/accounting/parties/${vendor.id}`, { isActive: false }).expect(
      200,
    );
  });

  describe('tax id history (P-2)', () => {
    let id: string;
    const history = async () =>
      (await get(`/accounting/parties/${id}/tax-id-history`).expect(200)).body;

    beforeAll(async () => {
      id = (
        await post('/accounting/parties', {
          code: 'H001',
          name: 'History Co',
          kind: 'customer',
          taxId: 'OLD-1',
        }).expect(201)
      ).body.id;
    });

    it('has no history until the tax id changes, and ignores a save of the same value', async () => {
      expect(await history()).toEqual([]);
      await patch(`/accounting/parties/${id}`, {
        taxId: 'OLD-1',
        name: 'History Co',
      }).expect(200);
      expect(await history()).toEqual([]);
    });

    it('records each change, newest first, with the value the party was created with', async () => {
      await patch(`/accounting/parties/${id}`, { taxId: 'NEW-2' }).expect(200);
      await patch(`/accounting/parties/${id}`, { taxId: null }).expect(200);
      const rows = await history();
      expect(
        rows.map(
          (r: { previousTaxId: string | null; newTaxId: string | null }) => [
            r.previousTaxId,
            r.newTaxId,
          ],
        ),
      ).toEqual([
        ['NEW-2', null],
        ['OLD-1', 'NEW-2'],
      ]);
    });

    it('is append-only, even for raw SQL', async () => {
      await expect(
        raw(sql`UPDATE ac_party_tax_id_history SET new_tax_id = 'x'`),
      ).rejects.toThrow(/append-only/);
      await expect(
        raw(sql`DELETE FROM ac_party_tax_id_history`),
      ).rejects.toThrow(/append-only/);
      await expect(raw(sql`TRUNCATE ac_party_tax_id_history`)).rejects.toThrow(
        /append-only/,
      );
    });

    it('keeps the party once it has history: it can be deactivated, not deleted', async () => {
      await del(`/accounting/parties/${id}`).expect(409);
      await patch(`/accounting/parties/${id}`, { isActive: false }).expect(200);
    });

    it('is readable by a member, and 404 for an unknown party', async () => {
      await api()
        .get(`/api/v1/accounting/parties/${id}/tax-id-history`)
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(200);
      await get(`/accounting/parties/${randomUUID()}/tax-id-history`).expect(
        404,
      );
    });
  });

  describe('registration and contact details (P-1)', () => {
    const TAX_ID = '27ABCDE1234F1Z0';
    let id: string;
    const put = (url: string, body: object, t = token) =>
      api().put(`/api/v1${url}`).set('Authorization', `Bearer ${t}`).send(body);

    beforeAll(async () => {
      id = (
        await post('/accounting/parties', {
          code: 'D001',
          name: 'Detail Co',
          kind: 'customer',
        }).expect(201)
      ).body.id;
    });

    it('reads empty details for a party that has none, so existing parties stay valid', async () => {
      const res = await get(`/accounting/parties/${id}/details`).expect(200);
      expect(res.body).toMatchObject({
        partyId: id,
        registrationType: null,
        contactPerson: null,
        address: null,
      });
    });

    it('saves contact details, and leaves fields that were not sent alone', async () => {
      await put(`/accounting/parties/${id}/details`, {
        contactPerson: 'Asha',
        address: '1 Main Road',
        city: 'Pune',
        postalCode: '411001',
      }).expect(200);
      const res = await put(`/accounting/parties/${id}/details`, {
        city: 'Mumbai',
      }).expect(200);
      expect(res.body).toMatchObject({
        contactPerson: 'Asha',
        city: 'Mumbai',
        postalCode: '411001',
      });
      const cleared = await put(`/accounting/parties/${id}/details`, {
        address: null,
      }).expect(200);
      expect(cleared.body.address).toBeNull();
    });

    it('keeps the MSME class and agreed days of a supplier', async () => {
      const url = `/accounting/parties/${id}/details`;
      await put(url, { msmeClass: 'huge' }).expect(400);
      await put(url, { msmeClass: 'micro', agreedCreditDays: 60 }).expect(200);
      expect((await get(url).expect(200)).body).toMatchObject({
        msmeClass: 'micro',
        agreedCreditDays: 60,
        city: 'Mumbai',
      });
      await put(url, { msmeClass: null, agreedCreditDays: null }).expect(200);
    });

    it('applies the registration rules from rule data', async () => {
      const url = `/accounting/parties/${id}/details`;
      await put(url, { registrationType: 'regular' }).expect(400); // needs a tax id
      await patch(`/accounting/parties/${id}`, { taxId: TAX_ID }).expect(200);
      await put(url, { registrationType: 'unregistered' }).expect(400); // must not have one
      await put(url, { registrationType: 'mystery' }).expect(400); // not a known type
      await put(url, { registrationType: 'regular' }).expect(200);
      await patch(`/accounting/parties/${id}`, { taxId: 'bad' }).expect(400); // format
      await patch(`/accounting/parties/${id}`, { taxId: null }).expect(400); // regular needs one
    });

    it('matches the tax id prefix to the party jurisdiction', async () => {
      await put(`/accounting/parties/${id}/tax-profile`, {
        jurisdictionCode: '29',
      }).expect(200);
      await patch(`/accounting/parties/${id}`, {
        taxId: '29ABCDE1234F1ZW',
      }).expect(200);
      await patch(`/accounting/parties/${id}`, { taxId: TAX_ID }).expect(400); // prefix 27 vs 29
    });

    it('lets a member read and edit details, as for the party itself', async () => {
      await api()
        .get(`/api/v1/accounting/parties/${id}/details`)
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(200);
      await put(
        `/accounting/parties/${id}/details`,
        { city: 'X' },
        memberToken,
      ).expect(200);
    });
  });

  it('lets a member read and create parties but not delete them', async () => {
    const m = (r: request.Test) =>
      r.set('Authorization', `Bearer ${memberToken}`);
    await m(api().get('/api/v1/accounting/parties')).expect(200);
    const created = (
      await m(api().post('/api/v1/accounting/parties'))
        .send({ code: 'M1', name: 'Member Made', kind: 'customer' })
        .expect(201)
    ).body;
    await m(api().delete(`/api/v1/accounting/parties/${created.id}`)).expect(
      403,
    );
  });
});
