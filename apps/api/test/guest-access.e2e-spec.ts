import { INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, MetadataScanner } from '@nestjs/core';
import request from 'supertest';
import type { App } from 'supertest/types';
import { GUEST_ACCESS_KEY } from '../src/core/common/decorators/guest-access.decorator';
import { IS_PUBLIC_KEY } from '../src/core/common/decorators/public.decorator';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

type Verb = 'get' | 'post' | 'patch' | 'put' | 'delete';
type Route = { verb: Verb; path: string; open: boolean; guest: boolean };

/** Every route any controller declares, read from the code so that new ones are swept without being listed. */
function routes(app: INestApplication): Route[] {
  const discovery = app.get(DiscoveryService, { strict: false });
  const scanner = new MetadataScanner();
  const found: Route[] = [];
  for (const wrapper of discovery.getControllers()) {
    const controller = wrapper.metatype as object;
    const prototype =
      (wrapper.instance as object) && Object.getPrototypeOf(wrapper.instance);
    if (!prototype) continue;
    const base = String(Reflect.getMetadata(PATH_METADATA, controller) ?? '');
    for (const name of scanner.getAllMethodNames(prototype)) {
      const handler = (prototype as Record<string, object>)[name];
      const method = Reflect.getMetadata(METHOD_METADATA, handler) as
        RequestMethod | undefined;
      if (method === undefined) continue;
      const read = (key: string) =>
        !!(
          Reflect.getMetadata(key, handler) ??
          Reflect.getMetadata(key, controller)
        );
      const path = [base, String(Reflect.getMetadata(PATH_METADATA, handler))]
        .join('/')
        .replace(/\/+/g, '/')
        .replace(/^\/|\/$/g, '');
      found.push({
        verb: (RequestMethod[method] === 'ALL'
          ? 'get'
          : RequestMethod[method].toLowerCase()) as Verb,
        path,
        open: read(IS_PUBLIC_KEY),
        guest: read(GUEST_ACCESS_KEY),
      });
    }
  }
  return found;
}

describe('Guests (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner: string;
  let guest: string;
  let guestId: string;

  const server = () => request(app.getHttpServer());
  const http = (token: string, verb: Verb, path: string) =>
    server()[verb](`/api/v1${path}`).set('Authorization', `Bearer ${token}`);
  const project = async (code: string, visibility: string, role?: string) => {
    const id = (
      await http(owner, 'post', '/tasks/projects')
        .send({ name: code, code, visibility })
        .expect(201)
    ).body.id as string;
    if (role)
      await http(owner, 'put', `/tasks/projects/${id}/members`)
        .send({ userId: guestId, role })
        .expect(200);
    return id;
  };
  const make = async (projectId: string, title: string) =>
    (await http(owner, 'post', '/tasks').send({ projectId, title }).expect(201))
      .body.id as string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks', 'notes'] });
    owner = (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
    const email = `outside-${tenant.slug}@e2e.test`;
    const invite = await http(owner, 'post', '/auth/invites')
      .send({ email, role: 'external-guest' })
      .expect(201);
    // The very first session, from accepting, is already a guest's.
    guest = (
      await server()
        .post('/api/v1/auth/invites/accept')
        .set('x-tenant-id', tenant.slug)
        .send({
          token: invite.body.inviteToken,
          password: 'GuestPass1!',
          fullName: 'Outside',
        })
        .expect(201)
    ).body.accessToken;
    guestId = invite.body.userId;
    await http(guest, 'get', '/notes').expect(403);
    expect(
      (await http(guest, 'get', '/auth/me').expect(200)).body,
    ).toMatchObject({ enabledFeatureKeys: ['tasks'], role: 'viewer' });
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('refuses every route that is not marked for guests', async () => {
    const all = routes(app);
    expect(all.length).toBeGreaterThan(300);
    const leaks: string[] = [];
    for (const route of all) {
      if (route.open || route.guest) continue;
      const path = route.path.replace(
        /:\w+/g,
        '00000000-0000-4000-8000-000000000000',
      );
      const res = await http(guest, route.verb, `/${path}`);
      if (res.status !== 403)
        leaks.push(`${route.verb} ${route.path} ${res.status}`);
    }
    expect(leaks).toEqual([]);
    // It calls every route of the application in turn.
  }, 120_000);

  it('opens only these routes to guests', () => {
    const marked = routes(app)
      .filter((r) => r.guest)
      .map((r) => `${r.verb} ${r.path}`)
      .sort();
    expect(marked).toMatchSnapshot();
  });

  it('shows only projects the guest was added to, and lets them comment at most', async () => {
    const openOther = await project('OPO', 'open');
    const openMine = await project('OPM', 'open', 'member');
    const closedMine = await project('CLM', 'private', 'viewer');
    const hidden = await make(openOther, 'not yours');
    const inOpen = await make(openMine, 'open one');
    const inClosed = await make(closedMine, 'closed one');

    const listed = (
      await http(guest, 'get', '/tasks?limit=50').expect(200)
    ).body.rows
      .map((r: { id: string }) => r.id)
      .sort();
    expect(listed).toEqual([inOpen, inClosed].sort());
    await http(guest, 'get', `/tasks/${hidden}`).expect(404);
    const projects = await http(guest, 'get', '/tasks/projects').expect(200);
    expect(projects.body.map((p: { id: string }) => p.id).sort()).toEqual(
      [openMine, closedMine].sort(),
    );
    expect(
      (
        await http(
          guest,
          'get',
          `/tasks/statuses?projectId=${openOther}`,
        ).expect(200)
      ).body,
    ).toEqual([]);

    const detail = (await http(guest, 'get', `/tasks/${inOpen}`).expect(200))
      .body;
    expect(detail).toMatchObject({ access: 'comment', activity: [] });
    expect(
      (await http(guest, 'get', `/tasks/${inClosed}`).expect(200)).body.access,
    ).toBe('view');
    await http(guest, 'post', `/tasks/${inClosed}/comments`)
      .send({ body: 'no' })
      .expect(403);

    const theirs = await http(owner, 'post', `/tasks/${inOpen}/comments`)
      .send({ body: 'ours' })
      .expect(201);
    const own = await http(guest, 'post', `/tasks/${inOpen}/comments`)
      .send({ body: 'mine' })
      .expect(201);
    await http(guest, 'post', `/tasks/${inOpen}/comments`)
      .send({ body: 'hey', mentionIds: [theirs.body.id] })
      .expect(400);
    await http(
      guest,
      'delete',
      `/tasks/${inOpen}/comments/${theirs.body.id}`,
    ).expect(403);
    await http(
      guest,
      'delete',
      `/tasks/${inOpen}/comments/${own.body.id}`,
    ).expect(200);
  });

  it('never gets past a restriction, even through a manager group or a link', async () => {
    const mine = await project('GRP', 'private', 'member');
    const other = await project('OTR', 'private');
    const row = await make(mine, 'secret');
    await http(owner, 'put', `/tasks/${row}/access`)
      .send({ restricted: true, userIds: [] })
      .expect(200);
    const group = (
      await http(owner, 'post', '/groups').send({ name: 'Bosses' }).expect(201)
    ).body.id;
    await http(owner, 'put', `/groups/${group}/members`)
      .send({ userIds: [guestId] })
      .expect(200);
    await http(owner, 'put', `/tasks/projects/${mine}/groups`)
      .send({ groupId: group, role: 'manager' })
      .expect(200);
    await http(guest, 'get', `/tasks/${row}`).expect(404);
    await http(owner, 'put', `/tasks/${row}/access`)
      .send({ restricted: true, userIds: [guestId] })
      .expect(200);
    await http(guest, 'get', `/tasks/${row}`).expect(200);

    const elsewhere = await make(other, 'linked in');
    await http(owner, 'put', `/tasks/${elsewhere}/projects/${mine}`).expect(
      200,
    );
    await http(guest, 'get', `/tasks/${elsewhere}`).expect(404);
  });

  it('cannot be made a project manager', async () => {
    const id = await project('MGR', 'private');
    await http(owner, 'put', `/tasks/projects/${id}/members`)
      .send({ userId: guestId, role: 'manager' })
      .expect(400);
  });
});
