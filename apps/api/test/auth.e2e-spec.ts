import { Client } from 'pg';
import { TenantsService } from '../src/core/tenants/tenants.service';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['notes', 'employees'] });
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  async function loginOwner() {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('x-tenant-id', tenant.slug)
      .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
      .expect(201);
    return res.body as { accessToken: string; refreshToken: string };
  }

  it('rejects login with a wrong password', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('x-tenant-id', tenant.slug)
      .send({ email: tenant.ownerEmail, password: 'totally-wrong' })
      .expect(401);
  });

  it('rejects requests for an unknown tenant slug', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('x-tenant-id', 'does-not-exist')
      .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
      .expect(404);
  });

  it('logs the owner in and exposes /auth/me with the right role', async () => {
    const { accessToken } = await loginOwner();

    const me = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(me.body).toMatchObject({
      email: tenant.ownerEmail,
      tenantSlug: tenant.slug,
      role: 'owner',
    });
  });

  it('rejects protected routes with no token', async () => {
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
  });

  describe('invite -> accept -> RBAC', () => {
    let memberAccessToken: string;

    it('lets an owner invite a new member', async () => {
      const { accessToken } = await loginOwner();

      const invite = await request(app.getHttpServer())
        .post('/api/v1/auth/invites')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ email: `member-${tenant.slug}@e2e.test`, role: 'member' })
        .expect(201);

      expect(invite.body.inviteToken).toEqual(expect.any(String));

      const accept = await request(app.getHttpServer())
        .post('/api/v1/auth/invites/accept')
        .set('x-tenant-id', tenant.slug)
        .send({
          token: invite.body.inviteToken,
          password: 'MemberPass1!',
          fullName: 'A Member',
        })
        .expect(201);

      expect(accept.body.accessToken).toEqual(expect.any(String));
      memberAccessToken = accept.body.accessToken;
    });

    it('allows the owner on an admin-gated route', async () => {
      const { accessToken } = await loginOwner();
      await request(app.getHttpServer())
        .get('/api/v1/tenants/members')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
    });

    it('denies a plain member on the same admin-gated route', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/tenants/members')
        .set('Authorization', `Bearer ${memberAccessToken}`)
        .expect(403);
    });

    it('still lets the member reach a feature-gated (not role-gated) route', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/notes')
        .set('Authorization', `Bearer ${memberAccessToken}`)
        .expect(200);
    });
  });

  describe('invites and existing accounts', () => {
    const http = () => request(app.getHttpServer());
    const password = 'MemberPass1!';
    let other: TestTenant;
    let otherToken: string;
    const login = (slug: string, email: string, pass: string) =>
      http()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', slug)
        .send({ email, password: pass });
    const asOther = (path: string, body: object) =>
      http()
        .post(`/api/v1/auth/${path}`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send(body);
    const accept = (token: string, pass: string) =>
      http()
        .post('/api/v1/auth/invites/accept')
        .set('x-tenant-id', other.slug)
        .send({ token, password: pass, fullName: 'Someone Else' });

    beforeAll(async () => {
      other = await provisionTestTenant({ features: [] });
      otherToken = (
        await login(other.slug, other.ownerEmail, other.ownerPassword).expect(
          201,
        )
      ).body.accessToken as string;
    });
    afterAll(async () => {
      // People of the first tenant joined this one; the helper deletes users, so take them out first.
      const client = new Client({
        connectionString: process.env.DATABASE_URL,
      });
      await client.connect();
      await client.query(
        `DELETE FROM tenant_memberships WHERE tenant_id = $1 AND user_id IN
           (SELECT user_id FROM tenant_memberships WHERE tenant_id = $2)`,
        [other.tenantId, tenant.tenantId],
      );
      await client.end();
      await teardownTestTenant(other);
    });

    it('never changes the password of an account that already has one', async () => {
      const { inviteToken } = (
        await asOther('invites', {
          email: tenant.ownerEmail,
          role: 'member',
        }).expect(201)
      ).body as { inviteToken: string };
      await accept(inviteToken, 'Attacker#Pass2026').expect(401);
      await login(other.slug, tenant.ownerEmail, 'Attacker#Pass2026').expect(
        401,
      );
      await login(tenant.slug, tenant.ownerEmail, tenant.ownerPassword).expect(
        201,
      );
      // The person themself joins with their own password.
      await accept(inviteToken, tenant.ownerPassword).expect(201);
      await login(other.slug, tenant.ownerEmail, tenant.ownerPassword).expect(
        201,
      );
    });

    it('still asks a new account for a strong password', async () => {
      const { inviteToken } = (
        await asOther('invites', {
          email: `weak-${other.slug}@e2e.test`,
          role: 'member',
        }).expect(201)
      ).body as { inviteToken: string };
      await accept(inviteToken, 'weak').expect(400);
      await accept(inviteToken, password).expect(201);
    });

    it('refuses to invite or create somebody who is already a member', async () => {
      const body = { email: other.ownerEmail, role: 'member' };
      await asOther('invites', body).expect(409);
      await asOther('users', body).expect(409);
      const me = await http()
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${otherToken}`)
        .expect(200);
      expect(me.body.role).toBe('owner');
    });

    it('limits password guesses per account, across invites', async () => {
      const email = `member-${tenant.slug}@e2e.test`;
      const invite = async () =>
        (await asOther('invites', { email, role: 'member' }).expect(201)).body
          .inviteToken as string;
      for (let i = 0; i < 5; i += 1)
        await accept(await invite(), `Wrong#Guess${i}`).expect(401);
      await accept(await invite(), password).expect(429);
    });
  });

  describe('accounts created for an employee', () => {
    const http = () => request(app.getHttpServer());
    const email = () => `hire-${tenant.slug}@e2e.test`;
    const send = async (path: string, body: object) => {
      const { accessToken } = await loginOwner();
      return http()
        .post(`/api/v1/${path}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send(body);
    };
    const invite = async () =>
      (await send('auth/invites', { email: email(), role: 'member' })).body
        .inviteToken as string;
    const accept = (token: string, password: string) =>
      http()
        .post('/api/v1/auth/invites/accept')
        .set('x-tenant-id', tenant.slug)
        .send({ token, password });

    it('lets them join by invite, choosing their own password', async () => {
      const created = await send('employees', {
        name: 'New Hire',
        phone: '+10000000000',
        email: email(),
      });
      expect(created.status).toBe(201);
      await accept(await invite(), 'HirePass1!').expect(201);
      await http()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: email(), password: 'HirePass1!' })
        .expect(201);
    });

    it('does not create a user for an email that has an account', async () => {
      const res = await send('auth/users', { email: email(), role: 'member' });
      expect(res.status).toBe(409);
    });

    it('asks an existing account for its second factor', async () => {
      const known = `second-factor-${tenant.slug}@e2e.test`;
      const client = new Client({
        connectionString: process.env.DATABASE_URL,
      });
      const first = (
        await send('auth/users', {
          email: known,
          role: 'member',
          password: 'KnownPass1!',
        })
      ).body as { userId: string };
      await client.connect();
      await client.query(
        'UPDATE users SET two_factor_enabled = true WHERE id = $1',
        [first.userId],
      );
      // Back to invited, as for a person who has not joined this tenant yet.
      await client.query(
        "UPDATE tenant_memberships SET status = 'invited' WHERE user_id = $1",
        [first.userId],
      );
      await client.end();
      const token = (
        await send('auth/invites', { email: known, role: 'member' })
      ).body.inviteToken as string;
      const res = await accept(token, 'KnownPass1!').expect(201);
      expect(res.body.twoFactorRequired).toBe(true);
      expect(res.body.accessToken).toBeUndefined();
    });
  });

  describe('refresh token rotation', () => {
    it('rotates on use and rejects reuse of the old token (theft detection)', async () => {
      const { refreshToken: firstRefresh } = await loginOwner();

      const rotated = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: firstRefresh })
        .expect(201);
      const secondRefresh = rotated.body.refreshToken as string;
      expect(secondRefresh).not.toBe(firstRefresh);

      // Reusing the now-revoked first token must fail...
      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: firstRefresh })
        .expect(401);

      // ...and revokes the whole family, so even the valid second token
      // (issued from the same chain) stops working.
      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: secondRefresh })
        .expect(401);
    });

    it('logout revokes the refresh token', async () => {
      const { accessToken, refreshToken } = await loginOwner();

      await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ refreshToken })
        .expect(201);

      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken })
        .expect(401);
    });
  });

  describe('tenant-mandated 2FA', () => {
    afterEach(async () => {
      // A limited session cannot turn off its own enrollment requirement.
      await app.get(TenantsService).updateSettings(tenant.tenantId, {
        settings: { security: { requireTwoFactor: false } },
      });
    });

    it('flags twoFactorSetupRequired on login once the tenant turns the setting on', async () => {
      const { accessToken: ownerToken } = await loginOwner();
      await request(app.getHttpServer())
        .patch('/api/v1/tenants/settings')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ settings: { security: { requireTwoFactor: true } } })
        .expect(200);

      const login = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201);

      expect(login.body.twoFactorSetupRequired).toBe(true);
      await request(app.getHttpServer())
        .patch('/api/v1/tenants/settings')
        .set('Authorization', `Bearer ${login.body.accessToken}`)
        .send({ settings: { security: { requireTwoFactor: false } } })
        .expect(403);
    });

    it('surfaces twoFactorSetupRequired on /auth/me for an existing session too', async () => {
      const { accessToken: ownerToken } = await loginOwner();
      await request(app.getHttpServer())
        .patch('/api/v1/tenants/settings')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ settings: { security: { requireTwoFactor: true } } })
        .expect(200);

      const me = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(me.body.twoFactorSetupRequired).toBe(true);
    });

    it('does not flag twoFactorSetupRequired when the tenant setting is off', async () => {
      const login = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201);

      expect(login.body.twoFactorSetupRequired).toBeUndefined();
    });
  });
});
