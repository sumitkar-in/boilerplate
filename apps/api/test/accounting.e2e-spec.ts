import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Accounting chart of accounts (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const patch = (url: string, body: object) =>
    auth(api().patch(`/api/v1${url}`)).send(body);
  const del = (url: string) => auth(api().delete(`/api/v1${url}`));

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['accounting'] });
    const login = await api()
      .post('/api/v1/auth/login')
      .set('x-tenant-id', tenant.slug)
      .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
      .expect(201);
    token = login.body.accessToken;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  const findGroup = async (name: string) => {
    const res = await get(
      `/accounting/groups?search=${encodeURIComponent(name)}`,
    ).expect(200);
    return res.body.rows.find((g: { name: string }) => g.name === name);
  };

  it('installs the default chart once and is repeatable', async () => {
    const first = await post('/accounting/chart/seed-default').expect(201);
    expect(first.body).toMatchObject({
      template: 'group-tree',
      verified: false,
      ledgersCreated: 12,
    });
    expect(first.body.groupsCreated).toBeGreaterThan(25);
    const second = await post('/accounting/chart/seed-default').expect(201);
    expect(second.body).toMatchObject({ groupsCreated: 0, ledgersCreated: 0 });
  });

  it('returns the chart as a nested tree with system ledgers in place', async () => {
    const tree = (await get('/accounting/chart/tree').expect(200)).body;
    const current = tree.find(
      (n: { name: string }) => n.name === 'Current Assets',
    );
    expect(current.children.map((c: { name: string }) => c.name)).toEqual(
      expect.arrayContaining(['Bank', 'Cash']),
    );
    const reserves = tree.find(
      (n: { name: string }) => n.name === 'Reserves and Retained Earnings',
    );
    expect(reserves.ledgers[0]).toMatchObject({
      code: 'SYS-RETAINED-EARNINGS',
      isSystem: true,
    });
  });

  it('creates a bank ledger under Bank and rejects rule violations', async () => {
    const bank = await findGroup('Bank');
    const created = await post('/accounting/ledgers', {
      name: 'HDFC Current',
      code: 'BANK-001',
      nature: 'asset',
      groupId: bank.id,
    }).expect(201);
    expect(created.body).toMatchObject({
      code: 'BANK-001',
      isSystem: false,
      isContra: false,
    });

    // nature must match the group
    await post('/accounting/ledgers', {
      name: 'Bad',
      code: 'BANK-002',
      nature: 'income',
      groupId: bank.id,
    }).expect(400);
    // codes are unique, case-insensitively
    await post('/accounting/ledgers', {
      name: 'Dup',
      code: 'bank-001',
      nature: 'asset',
      groupId: bank.id,
    }).expect(409);
    // unknown group, bad code, isSystem is not accepted from clients
    await post('/accounting/ledgers', {
      name: 'X',
      code: 'X-1',
      nature: 'asset',
      groupId: '00000000-0000-4000-8000-000000000000',
    }).expect(404);
    await post('/accounting/ledgers', {
      name: 'X',
      code: 'has space',
      nature: 'asset',
      groupId: bank.id,
    }).expect(400);
    await post('/accounting/ledgers', {
      name: 'X',
      code: 'X-2',
      nature: 'asset',
      groupId: bank.id,
      isSystem: true,
    }).expect(400);
  });

  it('protects system ledgers from edit and delete', async () => {
    const list = await get('/accounting/ledgers?search=SYS-ROUND').expect(200);
    const sys = list.body.rows[0];
    expect(sys.isSystem).toBe(true);
    await patch(`/accounting/ledgers/${sys.id}`, { name: 'Renamed' }).expect(
      409,
    );
    await del(`/accounting/ledgers/${sys.id}`).expect(409);
  });

  it('validates group parents: nature, cycles and nature changes', async () => {
    const assets = await findGroup('Current Assets');
    const income = await findGroup('Revenue');
    await post('/accounting/groups', {
      name: 'Wrong',
      nature: 'income',
      parentId: assets.id,
    }).expect(400);

    const child = (
      await post('/accounting/groups', {
        name: 'Petty Cash Boxes',
        nature: 'asset',
        parentId: assets.id,
      }).expect(201)
    ).body;
    const grandchild = (
      await post('/accounting/groups', {
        name: 'Site Boxes',
        nature: 'asset',
        parentId: child.id,
      }).expect(201)
    ).body;
    await patch(`/accounting/groups/${child.id}`, {
      parentId: grandchild.id,
    }).expect(400); // cycle
    await patch(`/accounting/groups/${child.id}`, {
      parentId: child.id,
    }).expect(400); // self
    await patch(`/accounting/groups/${child.id}`, { nature: 'income' }).expect(
      400,
    ); // has children
    await patch(`/accounting/groups/${grandchild.id}`, {
      parentId: income.id,
    }).expect(400); // nature mismatch
    await post('/accounting/groups', {
      name: 'petty cash boxes',
      nature: 'asset',
      parentId: assets.id,
    }).expect(409); // sibling name

    // a group that still has children or ledgers cannot be deleted
    await del(`/accounting/groups/${child.id}`).expect(409);
    await del(`/accounting/groups/${grandchild.id}`).expect(200);
    await del(`/accounting/groups/${child.id}`).expect(200);
  });

  it('validates input and is gated by the accounting feature key', async () => {
    await post('/accounting/groups', {}).expect(400);
    await post('/accounting/groups', { name: 'X', nature: 'bogus' }).expect(
      400,
    );
    await get('/accounting/ledgers/not-a-uuid').expect(400);

    const other = await provisionTestTenant({ features: [] });
    try {
      const login = await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', other.slug)
        .send({ email: other.ownerEmail, password: other.ownerPassword })
        .expect(201);
      const res = await api()
        .get('/api/v1/accounting/ledgers')
        .set('Authorization', `Bearer ${login.body.accessToken}`);
      expect([403, 404]).toContain(res.status);
    } finally {
      await teardownTestTenant(other);
    }
  });
});
