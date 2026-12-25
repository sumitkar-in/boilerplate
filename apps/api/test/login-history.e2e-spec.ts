import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Sign-in history (e2e)', () => {
  let app: INestApplication<App>;
  let mine: TestTenant;
  let other: TestTenant;
  const api = () => request(app.getHttpServer());
  const login = (t: TestTenant, password: string, email = t.ownerEmail) =>
    api()
      .post('/api/v1/auth/login')
      .set('x-tenant-id', t.slug)
      .set('User-Agent', 'e2e-browser')
      .send({ email, password });
  const history = async (token: string, url = '') =>
    (
      await api()
        .get(`/api/v1/auth/login-history${url}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200)
    ).body as { rows: Array<Record<string, string>>; total: number };

  beforeAll(async () => {
    app = await createTestApp();
    mine = await provisionTestTenant({ features: [] });
    other = await provisionTestTenant({ features: [] });
  });

  afterAll(async () => {
    await teardownTestTenant(mine);
    await teardownTestTenant(other);
    await app.close();
  });

  it('records sign-ins and refusals where the person belongs, and nowhere else', async () => {
    await login(mine, 'wrong-password-1').expect(401);
    const token = (await login(mine, mine.ownerPassword).expect(201)).body
      .accessToken as string;
    // A stranger to this workspace leaves it no trace, whatever password they use.
    await login(mine, other.ownerPassword, other.ownerEmail).expect(401);
    await login(mine, 'wrong-password-1', other.ownerEmail).expect(401);

    const own = await history(token);
    expect(own.rows.map((r) => r.outcome)).toEqual(['success', 'bad_password']);
    expect(own.rows[0]).toMatchObject({
      email: mine.ownerEmail,
      userAgent: 'e2e-browser',
    });
    const everyone = await history(token, '/all');
    expect(everyone.rows.map((r) => r.email)).not.toContain(other.ownerEmail);

    const theirs = (await login(other, other.ownerPassword).expect(201)).body
      .accessToken as string;
    const seen = await history(theirs, '/all');
    expect(seen.rows.map((r) => r.email)).not.toContain(mine.ownerEmail);
    await api().get('/api/v1/auth/login-history').expect(401);
  });
});
