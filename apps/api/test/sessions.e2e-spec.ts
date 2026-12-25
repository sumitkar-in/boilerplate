import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

type Session = { id: string; current: boolean; userAgent: string };

describe('Session management (e2e)', () => {
  let app: INestApplication<App>;
  let mine: TestTenant;
  let other: TestTenant;
  const api = () => request(app.getHttpServer());
  const login = async (t: TestTenant, agent: string) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', t.slug)
        .set('User-Agent', agent)
        .send({ email: t.ownerEmail, password: t.ownerPassword })
        .expect(201)
    ).body as { accessToken: string; refreshToken: string };
  const list = async (token: string) =>
    (
      await api()
        .get('/api/v1/auth/sessions')
        .set('Authorization', `Bearer ${token}`)
        .expect(200)
    ).body as Session[];
  const refresh = (refreshToken: string) =>
    api().post('/api/v1/auth/refresh').send({ refreshToken });
  const end = (token: string, id: string) =>
    api()
      .delete(`/api/v1/auth/sessions/${id}`)
      .set('Authorization', `Bearer ${token}`);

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

  it('lists your sessions, marks this one, and ends only your own', async () => {
    const laptop = await login(mine, 'laptop');
    const phone = await login(mine, 'phone');
    const stranger = await login(other, 'stranger');

    const sessions = await list(laptop.accessToken);
    expect(sessions.map((s) => s.userAgent).sort()).toEqual([
      'laptop',
      'phone',
    ]);
    expect(sessions.find((s) => s.current)?.userAgent).toBe('laptop');
    const phoneId = sessions.find((s) => s.userAgent === 'phone')!.id;

    await end(stranger.accessToken, phoneId).expect(404);
    await end(laptop.accessToken, phoneId).expect(200);
    await refresh(phone.refreshToken).expect(401);
    await end(laptop.accessToken, phoneId).expect(404);

    // Rotation keeps the session and which one is current.
    const next = (await refresh(laptop.refreshToken).expect(201)).body as {
      accessToken: string;
    };
    const after = await list(next.accessToken);
    expect(after).toHaveLength(1);
    expect(after[0].current).toBe(true);

    const tablet = await login(mine, 'tablet');
    const res = await api()
      .post('/api/v1/auth/sessions/revoke-others')
      .set('Authorization', `Bearer ${next.accessToken}`)
      .expect(200);
    expect(res.body).toEqual({ ended: 1 });
    await refresh(tablet.refreshToken).expect(401);
    expect(await list(stranger.accessToken)).toHaveLength(1);
  });
});
