import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { drainEvents } from './utils/drain-events';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

type Who = 'owner' | 'lead' | 'second' | 'dev';
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
const PEOPLE = ['lead', 'second', 'dev'] as const;

describe('Status approvals (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  const token = {} as Record<Who, string>;
  const userId = {} as Record<Who, string>;
  let projectId = '';
  let done = { id: '', key: 'done' };

  const server = () => request(app.getHttpServer());
  const http = (who: Who, method: Method, path: string) =>
    server()
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${token[who]}`);
  const login = async (email: string, password: string) =>
    (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;

  const add = async (title: string, body: object = {}) =>
    (
      await http('dev', 'post', '/tasks')
        .send({ projectId, title, ...body })
        .expect(201)
    ).body.id as string;
  const detail = async (who: Who, id: string) =>
    (await http(who, 'get', `/tasks/${id}`).expect(200)).body as {
      status: string;
      title: string;
      pendingApproval?: {
        requestId: string;
        toStatus: string;
        canDecide: boolean;
      };
    };
  const ask = (id: string, body: object = {}) =>
    http('dev', 'patch', `/tasks/${id}`)
      .send({ status: done.key, ...body })
      .expect(200);
  const decide = async (who: Who, id: string, what = 'approve') => {
    const waiting = (await detail('owner', id)).pendingApproval!;
    await http(who, 'post', `/approvals/requests/${waiting.requestId}/${what}`)
      .send({})
      .expect(200);
    await drainEvents(app, tenant);
  };
  const setMember = (who: Who, role: string) =>
    http('owner', 'put', `/tasks/projects/${projectId}/members`)
      .send({ userId: userId[who], role })
      .expect(200);

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    token.owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    for (const who of PEOPLE) {
      const email = `${who}-${tenant.slug}@e2e.test`;
      const invite = await http('owner', 'post', '/auth/invites')
        .send({ email, role: 'member' })
        .expect(201);
      userId[who] = invite.body.userId;
      await server()
        .post('/api/v1/auth/invites/accept')
        .set('x-tenant-id', tenant.slug)
        .send({
          token: invite.body.inviteToken,
          password: 'MemberPass1!',
          fullName: who,
        })
        .expect(201);
      token[who] = await login(email, 'MemberPass1!');
    }
    projectId = (
      await http('owner', 'post', '/tasks/projects')
        .send({ name: 'Gate', code: 'GT' })
        .expect(201)
    ).body.id;
    await setMember('lead', 'manager');
    await setMember('second', 'manager');
    await setMember('dev', 'member');
    const statuses = (
      await http(
        'owner',
        'get',
        `/tasks/statuses?projectId=${projectId}`,
      ).expect(200)
    ).body as Array<{ id: string; key: string }>;
    done = statuses.find((s) => s.key === 'done')!;
    await http('owner', 'patch', `/tasks/statuses/${done.id}`)
      .send({ requiresApproval: true })
      .expect(200);
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('keeps the task where it is, saves the rest, and moves it on approval', async () => {
    const id = await add('Ship it');
    const res = await ask(id, { title: 'Ship it now' });
    expect(res.body.pendingApproval).toBe(done.key);
    expect(await detail('dev', id)).toMatchObject({
      status: 'todo',
      title: 'Ship it now',
      pendingApproval: { canDecide: false },
    });
    const waiting = (await detail('lead', id)).pendingApproval!;
    expect(waiting.canDecide).toBe(true);
    await http(
      'dev',
      'post',
      `/approvals/requests/${waiting.requestId}/approve`,
    )
      .send({})
      .expect(403);
    // Either manager will do.
    await decide('second', id);
    const after = await detail('dev', id);
    expect(after.status).toBe(done.key);
    expect(after.pendingApproval).toBeUndefined();
    // Put away and brought back, it is not asked for again.
    await http('dev', 'post', `/tasks/${id}/archive`).expect(201);
    await http('dev', 'post', `/tasks/${id}/restore`).expect(201);
    expect((await detail('dev', id)).status).toBe(done.key);
  });

  it('leaves it alone when rejected, or when it moved while waiting', async () => {
    const no = await add('No');
    await ask(no);
    await decide('lead', no, 'reject');
    expect((await detail('dev', no)).status).toBe('todo');

    const moved = await add('Moved on');
    await ask(moved);
    const { requestId } = (await detail('lead', moved)).pendingApproval!;
    await http('dev', 'patch', `/tasks/${moved}`)
      .send({ status: 'in_progress' })
      .expect(200);
    await http('lead', 'post', `/approvals/requests/${requestId}/approve`)
      .send({})
      .expect(409);
    expect((await detail('dev', moved)).status).toBe('in_progress');
  });

  it('has no way round the approval', async () => {
    await http('dev', 'post', '/tasks')
      .send({ projectId, title: 'Born done', status: done.key })
      .expect(409);
    const id = await add('Sneaky');
    const bulk = await http('dev', 'patch', '/tasks/bulk')
      .send({ ids: [id], status: done.key })
      .expect(200);
    expect(bulk.body).toEqual({ updated: 0, waiting: 1 });
    await http('dev', 'put', `/tasks/${id}/position`)
      .send({ status: done.key })
      .expect(200);
    expect((await detail('dev', id)).status).toBe('todo');
    const other = (
      await http('owner', 'post', '/tasks/projects')
        .send({ name: 'Free', code: 'FR' })
        .expect(201)
    ).body.id;
    const elsewhere = (
      await http('owner', 'post', '/tasks')
        .send({ projectId: other, title: 'Finished', status: done.key })
        .expect(201)
    ).body.id;
    await http('owner', 'patch', `/tasks/${elsewhere}`)
      .send({ projectId })
      .expect(409);
    const statuses = (
      await http(
        'owner',
        'get',
        `/tasks/statuses?projectId=${projectId}`,
      ).expect(200)
    ).body as Array<{ id: string; key: string }>;
    const todo = statuses.find((s) => s.key === 'todo')!;
    await http(
      'owner',
      'delete',
      `/tasks/statuses/${todo.id}?moveTo=${done.key}`,
    ).expect(409);
  });

  it('sends a sole manager to the owner', async () => {
    await setMember('second', 'member');
    const id = await (async () => {
      const made = await add('My own');
      await http('lead', 'patch', `/tasks/${made}`)
        .send({ status: done.key })
        .expect(200);
      return made;
    })();
    expect((await detail('owner', id)).pendingApproval!.canDecide).toBe(true);
    await decide('owner', id);
    expect((await detail('lead', id)).status).toBe(done.key);
  });
});
