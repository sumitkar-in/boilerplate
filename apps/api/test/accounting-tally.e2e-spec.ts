import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { TallyExportService } from '../src/modules/accounting/tally-export.service';
import type { TenantContext } from '../src/core/tenants/tenant-context';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Tally export (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let other: TestTenant;
  let token: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const context = (t: TestTenant) =>
    ({
      tenantId: t.tenantId,
      tenantSlug: t.slug,
      schemaName: t.schemaName,
      userId: randomUUID(),
      permissions: new Set(['*']),
    }) as unknown as TenantContext;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['accounting'] });
    other = await provisionTestTenant({ features: ['accounting'] });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken as string;
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await auth(api().put('/api/v1/accounting/settings/base-currency'))
      .send({ currency: 'INR' })
      .expect(200);
    const first = async (url: string) =>
      ((await get(url).expect(200)).body as { rows: Array<{ id: string }> })
        .rows[0].id;
    const jv = await first('/accounting/voucher-types?search=JV');
    const suspense = await first('/accounting/ledgers?search=SYS-SUSPENSE');
    const roundOff = await first('/accounting/ledgers?search=Round-off');
    for (const voucherDate of ['2026-04-01', '2026-05-01'])
      await post('/accounting/vouchers', {
        voucherTypeId: jv,
        voucherDate,
        currency: 'INR',
        idempotencyKey: randomUUID(),
        lines: [
          { ledgerId: suspense, side: 'debit', minor: '1050' },
          { ledgerId: roundOff, side: 'credit', minor: '1050' },
        ],
      }).expect(201);
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await teardownTestTenant(other);
    await app.close();
  });

  it('writes the vouchers of the range, each balancing, with their ledgers', async () => {
    const { xml, vouchers } = await app
      .get(TallyExportService)
      .build(context(tenant), { from: '2026-04-01', to: '2026-04-30' });
    expect(vouchers).toBe(1);
    expect(xml).toContain('<DATE>20260401</DATE>');
    expect(xml).not.toContain('<DATE>20260501</DATE>');
    expect(xml.match(/<LEDGER /g)).toHaveLength(2);
    expect(xml).toContain('<AMOUNT>-10.50</AMOUNT>');
    expect(xml).toContain('<AMOUNT>10.50</AMOUNT>');
  });

  it('refuses a missing or backwards range', async () => {
    const service = app.get(TallyExportService);
    await expect(service.build(context(tenant), {})).rejects.toThrow(
      'first date',
    );
    await expect(
      service.build(context(tenant), { from: '2026-05-01', to: '2026-04-01' }),
    ).rejects.toThrow('last date');
  });

  it('holds nothing of another company', async () => {
    await expect(
      app
        .get(TallyExportService)
        .build(context(other), { from: '2026-04-01', to: '2026-05-31' }),
    ).rejects.toThrow('base currency');
  });
});
