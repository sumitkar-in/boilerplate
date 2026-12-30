import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

type Maps = {
  partyControl: Array<{
    kind: string;
    controlGroupId: string;
    codeTemplate: string;
  }>;
  systemLedgers: Array<{ role: string; ledgerId: string }>;
  roleNatures: Record<string, string>;
};

describe('Accounting settings: party control and system ledger roles (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let memberToken: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test, t = token) =>
    r.set('Authorization', `Bearer ${t}`);
  const get = (url: string, t = token) => auth(api().get(`/api/v1${url}`), t);
  const post = (url: string, body: object = {}, t = token) =>
    auth(api().post(`/api/v1${url}`), t).send(body);
  const put = (url: string, body: object, t = token) =>
    auth(api().put(`/api/v1${url}`), t).send(body);
  const login = async (email: string, password: string) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const maps = async () =>
    (await get('/accounting/settings/maps').expect(200)).body as Maps;
  const ledgerByCode = async (code: string) =>
    (
      await get(`/accounting/ledgers?search=${code}&limit=50`).expect(200)
    ).body.rows.find((l: { code: string }) => l.code === code) as {
      id: string;
      nature: string;
    };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `member-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email,
      role: 'member',
      password: 'E2ePassw0rd!Aa1',
    }).expect(201);
    memberToken = await login(email, 'E2ePassw0rd!Aa1');
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('has nothing mapped before the chart is installed, and a party cannot be created yet', async () => {
    const m = await maps();
    expect(m.partyControl).toEqual([]);
    expect(m.systemLedgers).toEqual([]);
    await post('/accounting/parties', {
      code: 'C1',
      name: 'Early',
      kind: 'customer',
    }).expect(409);
  });

  it('fills both settings when the default chart is installed, and keeps them on a second install', async () => {
    await post('/accounting/chart/seed-default').expect(201);
    const first = await maps();
    expect(first.partyControl.map((p) => p.kind).sort()).toEqual([
      'payable',
      'receivable',
    ]);
    expect(
      first.partyControl.find((p) => p.kind === 'receivable')?.codeTemplate,
    ).toBe('R-{code}');
    expect(first.systemLedgers.map((s) => s.role).sort()).toEqual([
      'cost_of_goods_sold',
      'fx_realised',
      'fx_revaluation',
      'fx_unrealised',
      'inventory',
      'opening_balance',
      'retained_earnings',
      'round_off',
      'stock_adjustment',
      'stock_consumption',
      'stock_in_transit',
      'stock_received_not_billed',
      'suspense',
    ]);
    const suspense = await ledgerByCode('SYS-SUSPENSE');
    expect(
      first.systemLedgers.find((s) => s.role === 'suspense')?.ledgerId,
    ).toBe(suspense.id);
    await post('/accounting/chart/seed-default').expect(201);
    expect(await maps()).toEqual(first);
  });

  it('tells the client which nature each party control group needs', async () => {
    expect((await maps()).partyNatures).toEqual({
      receivable: 'asset',
      payable: 'liability',
    });
  });

  it('refuses a ledger of the wrong nature for a role', async () => {
    const bank = await post('/accounting/ledgers', {
      name: 'Some asset',
      code: 'ASSET-X',
      nature: 'asset',
      groupId: (await maps()).partyControl.find((p) => p.kind === 'receivable')!
        .controlGroupId,
    }).expect(201);
    const res = await put('/accounting/settings/system-ledgers', {
      entries: [{ role: 'round_off', ledgerId: bank.body.id }],
    }).expect(400);
    expect(res.body.message).toContain('expense');
  });

  it('remaps a role to another ledger of the right nature', async () => {
    const other = await post('/accounting/ledgers', {
      name: 'Other round-off',
      code: 'RO-2',
      nature: 'expense',
      groupId: (await get('/accounting/groups?search=Operating').expect(200))
        .body.rows[0].id,
    }).expect(201);
    const m = await put('/accounting/settings/system-ledgers', {
      entries: [{ role: 'round_off', ledgerId: other.body.id }],
    }).expect(200);
    expect(
      m.body.systemLedgers.find((s: { role: string }) => s.role === 'round_off')
        .ledgerId,
    ).toBe(other.body.id);
  });

  it('builds a new party ledger code from the template and leaves old ones alone', async () => {
    const before = await post('/accounting/parties', {
      code: 'OLD1',
      name: 'Old',
      kind: 'customer',
    }).expect(201);
    const control = (await maps()).partyControl.find(
      (p) => p.kind === 'receivable',
    )!;
    await put('/accounting/settings/party-control', {
      entries: [
        {
          kind: 'receivable',
          controlGroupId: control.controlGroupId,
          codeTemplate: 'AR.{code}',
        },
      ],
    }).expect(200);
    const after = await post('/accounting/parties', {
      code: 'NEW1',
      name: 'New',
      kind: 'customer',
    }).expect(201);
    const codeOf = async (id: string) =>
      (await get(`/accounting/ledgers/${id}`).expect(200)).body.code as string;
    expect(await codeOf(before.body.receivableLedgerId)).toBe('R-OLD1');
    expect(await codeOf(after.body.receivableLedgerId)).toBe('AR.NEW1');
  });

  it('rejects a bad template and a control group of the wrong nature', async () => {
    const control = (await maps()).partyControl.find(
      (p) => p.kind === 'receivable',
    )!;
    await put('/accounting/settings/party-control', {
      entries: [
        {
          kind: 'receivable',
          controlGroupId: control.controlGroupId,
          codeTemplate: 'NOCODE',
        },
      ],
    }).expect(400);
    const payable = (await maps()).partyControl.find(
      (p) => p.kind === 'payable',
    )!;
    const res = await put('/accounting/settings/party-control', {
      entries: [
        {
          kind: 'receivable',
          controlGroupId: payable.controlGroupId,
          codeTemplate: 'R-{code}',
        },
      ],
    }).expect(400);
    expect(res.body.message).toContain('asset');
  });

  it('lets a member read the settings but not change them', async () => {
    await get('/accounting/settings/maps', memberToken).expect(200);
    await put(
      '/accounting/settings/system-ledgers',
      { entries: [] },
      memberToken,
    ).expect(403);
    const control = (await maps()).partyControl[0];
    await put(
      '/accounting/settings/party-control',
      {
        entries: [
          {
            kind: control.kind,
            controlGroupId: control.controlGroupId,
            codeTemplate: 'X{code}',
          },
        ],
      },
      memberToken,
    ).expect(403);
  });

  describe('ageing bucket edges', () => {
    const buckets = async (query = '') =>
      (await get(`/accounting/reports/ageing${query}`).expect(200)).body
        .buckets as string[];

    it('uses the default until the tenant sets its own, then the tenant edges, then the default again', async () => {
      expect(await buckets()).toEqual([
        'current',
        '1-30',
        '31-60',
        '61-90',
        '90+',
      ]);
      const set = await put('/accounting/settings/ageing-edges', {
        edges: [15, 45],
      }).expect(200);
      expect(set.body.ageingEdges).toEqual([15, 45]);
      expect(set.body.defaultAgeingEdges).toEqual([30, 60, 90]);
      expect(await buckets()).toEqual(['current', '1-15', '16-45', '45+']);
      await put('/accounting/settings/ageing-edges', { edges: null }).expect(
        200,
      );
      expect(await buckets()).toEqual([
        'current',
        '1-30',
        '31-60',
        '61-90',
        '90+',
      ]);
    });

    it('lets a request override the tenant setting', async () => {
      await put('/accounting/settings/ageing-edges', {
        edges: [15, 45],
      }).expect(200);
      expect(await buckets('?edges=7,14')).toEqual([
        'current',
        '1-7',
        '8-14',
        '14+',
      ]);
      await put('/accounting/settings/ageing-edges', { edges: null }).expect(
        200,
      );
    });

    it('rejects edges that are not ascending whole days, and a member cannot change them', async () => {
      for (const edges of [
        [30, 30],
        [60, 30],
        [0],
        [3651],
        [1, 2, 3, 4, 5, 6, 7],
      ]) {
        await put('/accounting/settings/ageing-edges', { edges }).expect(400);
      }
      await put(
        '/accounting/settings/ageing-edges',
        { edges: [10] },
        memberToken,
      ).expect(403);
      expect(
        (await get('/accounting/settings').expect(200)).body.ageingEdges,
      ).toBeNull();
    });
  });
});
