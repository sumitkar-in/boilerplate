import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('The send log (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;

  const server = () => request(app.getHttpServer());
  const login = async (email: string, password: string) =>
    (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const read = (token: string) =>
    server()
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['notifications'] });
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('is for owners and admins, not members or viewers', async () => {
    const owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    await read(owner).expect(200);
    for (const role of ['member', 'viewer']) {
      const email = `${role}-${tenant.slug}@e2e.test`;
      const invite = await server()
        .post('/api/v1/auth/invites')
        .set('Authorization', `Bearer ${owner}`)
        .send({ email, role })
        .expect(201);
      await server()
        .post('/api/v1/auth/invites/accept')
        .set('x-tenant-id', tenant.slug)
        .send({
          token: invite.body.inviteToken,
          password: 'MemberPass1!',
          fullName: role,
        })
        .expect(201);
      await read(await login(email, 'MemberPass1!')).expect(403);
    }
  });
});
