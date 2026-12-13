import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Inventory masters: units, categories and items (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let pcs: { id: string };
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1/inventory${url}`));
  const post = (url: string, body: object) =>
    auth(api().post(`/api/v1/inventory${url}`)).send(body);
  const patch = (url: string, body: object) =>
    auth(api().patch(`/api/v1/inventory${url}`)).send(body);
  const del = (url: string) => auth(api().delete(`/api/v1/inventory${url}`));

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['inventory'] });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
    pcs = (
      await post('/uoms', { code: 'PCS', name: 'Pieces', qtyScale: 0 }).expect(
        201,
      )
    ).body;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('generates category codes, skipping one typed by hand, and keeps the tree free of cycles', async () => {
    await post('/categories', { code: 'IG00001', name: 'Typed' }).expect(201);
    const parent = (await post('/categories', { name: 'Tools' }).expect(201))
      .body;
    expect(parent.code).toBe('IG00002');
    const child = (
      await post('/categories', {
        name: 'Hand tools',
        parentId: parent.id,
      }).expect(201)
    ).body;
    await post('/categories', { name: 'tools' }).expect(409);
    await patch(`/categories/${parent.id}`, { parentId: child.id }).expect(400);
    await patch(`/categories/${parent.id}`, { name: null }).expect(400);
    const list = (await get('/categories?search=Tools').expect(200)).body;
    expect(
      list.rows.find((r: { id: string }) => r.id === parent.id),
    ).toMatchObject({ childCount: 1, itemCount: 0 });
    await del(`/categories/${parent.id}`).expect(409);
  });

  it('numbers items, keeps names unique in a category and protects units and categories in use', async () => {
    const category = (await post('/categories', { name: 'Paint' }).expect(201))
      .body;
    const item = (
      await post('/items', {
        name: 'Primer',
        kind: 'goods',
        isStocked: true,
        baseUomId: pcs.id,
        categoryId: category.id,
      }).expect(201)
    ).body;
    expect(item.sku).toBe('IT00001');
    await post('/items', {
      name: 'PRIMER',
      kind: 'goods',
      baseUomId: pcs.id,
      categoryId: category.id,
    }).expect(409);
    await post('/items', {
      name: 'Fitting',
      kind: 'service',
      isStocked: true,
      baseUomId: pcs.id,
    }).expect(400);
    await patch(`/items/${item.id}`, { kind: 'service' }).expect(400);
    await patch(`/uoms/${pcs.id}`, { qtyScale: 2 }).expect(409);
    await del(`/uoms/${pcs.id}`).expect(409);
    await del(`/categories/${category.id}`).expect(409);
    // An item keeps a category that was deactivated after it was chosen; a new item cannot take it.
    await patch(`/categories/${category.id}`, { isActive: false }).expect(200);
    await patch(`/items/${item.id}`, {
      name: 'Primer white',
      categoryId: category.id,
    }).expect(200);
    await post('/items', {
      name: 'Thinner',
      kind: 'goods',
      baseUomId: pcs.id,
      categoryId: category.id,
    }).expect(400);
  });

  it('is closed to a tenant without the feature', async () => {
    const other = await provisionTestTenant();
    try {
      const t = (
        await api()
          .post('/api/v1/auth/login')
          .set('x-tenant-id', other.slug)
          .send({ email: other.ownerEmail, password: other.ownerPassword })
          .expect(201)
      ).body.accessToken;
      await api()
        .get('/api/v1/inventory/items')
        .set('Authorization', `Bearer ${t}`)
        .expect(403);
    } finally {
      await teardownTestTenant(other);
    }
  });
});
