import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { generateSync, generateSecret } from 'otplib';
import request from 'supertest';
import { Pool } from 'pg';
import { PG_POOL } from '../src/core/database/database.providers';
import { SeedCipher } from '../src/core/config/mfa-keys';
import { TwoFactorService } from '../src/core/auth/two-factor.service';
import { TenantProvisioningService } from '../src/core/tenants/tenant-provisioning.service';
import { TenantsService } from '../src/core/tenants/tenants.service';
import { createTestApp } from './utils/test-app';
import { provisionTestTenant, teardownTestTenant } from './utils/test-db';

describe('Security controls', () => {
  let app: INestApplication;
  let pool: Pool;
  beforeAll(async () => {
    app = await createTestApp();
    pool = app.get(PG_POOL);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('restricts existing, new and refreshed sessions, encrypts pending seeds and confirms once', async () => {
    const t = await provisionTestTenant();
    try {
      const http = request(app.getHttpServer());
      const login = () =>
        http
          .post('/api/v1/auth/login')
          .set('x-tenant-id', t.slug)
          .send({ email: t.ownerEmail, password: t.ownerPassword })
          .expect(201);
      const first = await login();
      await app.get(TenantsService).updateSettings(t.tenantId, {
        settings: { security: { requireTwoFactor: true } },
      });
      const limited = await login();
      expect(limited.body.twoFactorSetupRequired).toBe(true);
      const renewed = await http
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: limited.body.refreshToken })
        .expect(201);
      for (const r of [first, limited, renewed]) {
        await http
          .get('/api/v1/tenants/settings')
          .set('Authorization', 'Bearer ' + r.body.accessToken)
          .expect(403);
      }
      const auth = 'Bearer ' + renewed.body.accessToken;
      const setup = () =>
        http.post('/api/v1/auth/2fa/setup').set('Authorization', auth);
      const confirm = (secret: string) =>
        http
          .post('/api/v1/auth/2fa/enable')
          .set('Authorization', auth)
          .send({ code: generateSync({ secret }) });
      const initial = await setup().expect(201);
      const secret = initial.body.secret;
      const get = async () =>
        (
          await pool.query(
            'SELECT id,two_factor_secret FROM users WHERE email=$1',
            [t.ownerEmail],
          )
        ).rows[0];
      const user = await get();
      expect(user.two_factor_secret).toBeNull();
      const pending = await pool.query(
        'SELECT ciphertext FROM two_factor_enrollments WHERE user_id=$1',
        [user.id],
      );
      expect(pending.rows[0].ciphertext).not.toContain(secret);
      await confirm(secret).expect(201);
      await confirm(secret).expect(400);
      const active = (await get()).two_factor_secret;
      expect(new SeedCipher().open(user.id, active)).toBe(secret);
      await http
        .get('/api/v1/tenants/settings')
        .set('Authorization', auth)
        .expect(200);
      await setup().expect(401);
      const replacement = await setup()
        .send({ currentCode: generateSync({ secret }) })
        .expect(201);
      expect((await get()).two_factor_secret).toBe(active);
      await pool.query(
        'UPDATE two_factor_enrollments SET expires_at=now() WHERE user_id=$1',
        [user.id],
      );
      await confirm(replacement.body.secret).expect(400);
      expect((await get()).two_factor_secret).toBe(active);
      const final = await setup()
        .send({ currentCode: generateSync({ secret }) })
        .expect(201);
      await confirm(final.body.secret).expect(201);
      expect(
        new SeedCipher().open(user.id, (await get()).two_factor_secret),
      ).toBe(final.body.secret);
      const status = await http
        .get('/api/v1/auth/me')
        .set('Authorization', auth)
        .expect(200);
      expect(status.body.factorReplacedAt).toEqual(expect.any(String));
      const codes = await pool.query(
        'SELECT id FROM two_factor_backup_codes WHERE user_id=$1',
        [user.id],
      );
      expect(codes.rowCount).toBe(10);
    } finally {
      await teardownTestTenant(t);
    }
  });

  it('migrates a legacy seed once without changing its value', async () => {
    const t = await provisionTestTenant();
    try {
      const secret = generateSecret();
      await pool.query(
        'UPDATE users SET two_factor_secret=$1,two_factor_enabled=true WHERE email=$2',
        [secret, t.ownerEmail],
      );
      const service = app.get(TwoFactorService);
      await service.onModuleInit();
      const read = async () =>
        (
          await pool.query(
            'SELECT id,two_factor_secret FROM users WHERE email=$1',
            [t.ownerEmail],
          )
        ).rows[0];
      const row = await read();
      expect(new SeedCipher().open(row.id, row.two_factor_secret)).toBe(secret);
      await service.onModuleInit();
      expect(await read()).toEqual(row);
    } finally {
      await teardownTestTenant(t);
    }
  });

  it('rolls back a failed deletion, clears cached identity and isolates slug reuse', async () => {
    const svc = app.get(TenantProvisioningService);
    const repo = app.get(TenantsService);
    const slug = 'recycle-' + randomUUID();
    const t = await svc.provisionTenant(slug, []);
    expect((await repo.findBySlug(slug))?.id).toBe(t.id);
    const blocker = 'hold_' + randomUUID().replaceAll('-', '');
    await pool.query(
      `CREATE TABLE "${blocker}" (id uuid REFERENCES tenants(id))`,
    );
    try {
      await pool.query(`INSERT INTO "${blocker}" VALUES ($1)`, [t.id]);
      await expect(svc.deleteTenant(t.id)).rejects.toMatchObject({
        code: '23503',
      });
      expect((await repo.findById(t.id))?.status).toBe('active');
      expect(
        (await pool.query('SELECT to_regnamespace($1) AS name', [t.schemaName]))
          .rows[0].name,
      ).toBe(t.schemaName);
    } finally {
      await pool.query(`DROP TABLE "${blocker}"`);
    }
    await svc.deleteTenant(t.id);
    expect(await repo.findBySlug(slug)).toBeUndefined();
    const replacement = await svc.provisionTenant(slug, []);
    expect(replacement.schemaName).not.toBe(t.schemaName);
    await svc.deleteTenant(replacement.id);
  });
});
