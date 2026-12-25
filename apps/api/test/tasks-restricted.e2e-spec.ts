import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

type Who = 'owner' | 'manager' | 'member' | 'viewer' | 'outsider';
type Kind = 'open' | 'private' | 'restricted' | 'restrictedPrivate';

/** Who sees which task. Listed: `member` is named on both restricted ones. */
const SEES: Record<Kind, Who[]> = {
  open: ['owner', 'manager', 'member', 'viewer', 'outsider'],
  private: ['owner', 'manager', 'member', 'viewer'],
  restricted: ['owner', 'manager', 'member'],
  restrictedPrivate: ['owner', 'manager', 'member'],
};
const PEOPLE: Who[] = ['owner', 'manager', 'member', 'viewer', 'outsider'];

describe('Task access matrix (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  const token = {} as Record<Who, string>;
  const userId = {} as Record<Who, string>;
  const taskId = {} as Record<Kind, string>;
  const projectId = {} as Record<'open' | 'private', string>;

  const server = () => request(app.getHttpServer());
  const http = (
    who: Who,
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    path: string,
  ) =>
    server()
      [method](`/api/v1/tasks${path}`)
      .set('Authorization', `Bearer ${token[who]}`);
  const login = async (email: string, password: string) =>
    (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    token.owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    const password = 'MemberPass1!';
    for (const who of PEOPLE.filter((p) => p !== 'owner')) {
      const email = `${who}-${tenant.slug}@e2e.test`;
      const invite = await server()
        .post('/api/v1/auth/invites')
        .set('Authorization', `Bearer ${token.owner}`)
        .send({ email, role: 'member' })
        .expect(201);
      await server()
        .post('/api/v1/auth/invites/accept')
        .set('x-tenant-id', tenant.slug)
        .send({ token: invite.body.inviteToken, password, fullName: who })
        .expect(201);
      token[who] = await login(email, password);
    }
    for (const visibility of ['open', 'private'] as const) {
      const code = visibility === 'open' ? 'OPN' : 'PRV';
      projectId[visibility] = (
        await http('owner', 'post', '/projects')
          .send({ name: code, code, visibility })
          .expect(201)
      ).body.id;
    }
    const people = (
      await http(
        'owner',
        'get',
        `/projects/${projectId.private}/members`,
      ).expect(200)
    ).body as Array<{ userId: string; email: string }>;
    for (const who of PEOPLE)
      userId[who] = people.find((p) =>
        who === 'owner'
          ? p.email === tenant.ownerEmail.toLowerCase() ||
            p.email === tenant.ownerEmail
          : p.email.startsWith(`${who}-`),
      )!.userId;
    for (const project of Object.values(projectId))
      for (const role of ['manager', 'member', 'viewer'] as const)
        await http('owner', 'put', `/projects/${project}/members`)
          .send({ userId: userId[role], role })
          .expect(200);
    const kinds: Array<[Kind, 'open' | 'private', boolean]> = [
      ['open', 'open', false],
      ['private', 'private', false],
      ['restricted', 'open', true],
      ['restrictedPrivate', 'private', true],
    ];
    for (const [kind, project, restricted] of kinds) {
      taskId[kind] = (
        await http('owner', 'post', '')
          .send({
            projectId: projectId[project],
            title: `${kind} task`,
            type: 'epic',
          })
          .expect(201)
      ).body.id;
      if (restricted)
        await http('owner', 'put', `/${taskId[kind]}/access`)
          .send({ restricted: true, userIds: [userId.member] })
          .expect(200);
    }
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it.each(PEOPLE)('%s: listed exactly when openable', async (who) => {
    const listed = (await http(who, 'get', '?limit=100').expect(200)).body.rows
      .map((r: { id: string }) => r.id)
      .sort();
    const roadmap = (await http(who, 'get', '/roadmap').expect(200)).body
      .map((r: { id: string }) => r.id)
      .sort();
    const expected: string[] = [];
    for (const kind of Object.keys(SEES) as Kind[]) {
      const sees = SEES[kind].includes(who);
      await http(who, 'get', `/${taskId[kind]}`).expect(sees ? 200 : 404);
      if (sees) expected.push(taskId[kind]);
      else {
        await http(who, 'patch', `/${taskId[kind]}`)
          .send({ title: 'x' })
          .expect(404);
        await http(who, 'post', `/${taskId[kind]}/comments`)
          .send({ body: 'hi' })
          .expect(404);
        await http(who, 'get', `/${taskId[kind]}/access`).expect(404);
      }
    }
    expect(listed).toEqual(expected.sort());
    expect(roadmap).toEqual(expected.sort());
  });

  it('cannot be reached through a parent, a link, a template or a bulk delete', async () => {
    const hidden = taskId.restricted;
    await http('outsider', 'post', '')
      .send({ projectId: projectId.open, title: 'c', parentId: hidden })
      .expect(404);
    const mine = (
      await http('outsider', 'post', '')
        .send({ projectId: projectId.open, title: 'mine' })
        .expect(201)
    ).body.id;
    await http('outsider', 'post', `/${mine}/links`)
      .send({ targetTaskId: hidden, type: 'relates' })
      .expect(404);
    expect(
      (
        await http('outsider', 'post', '/bulk-delete')
          .send({ ids: [hidden] })
          .expect(201)
      ).body.deleted,
    ).toBe(0);
    await http('owner', 'post', `/${hidden}/template`)
      .send({ name: 'Secret' })
      .expect(409);
  });

  it('passes the restriction to copies and subtasks', async () => {
    const copy = (
      await http('member', 'post', `/${taskId.restricted}/clone`).expect(201)
    ).body.id;
    const sub = (
      await http('member', 'post', '')
        .send({
          projectId: projectId.open,
          title: 's',
          type: 'subtask',
          parentId: taskId.restricted,
        })
        .expect(201)
    ).body.id;
    for (const id of [copy, sub]) {
      await http('outsider', 'get', `/${id}`).expect(404);
      await http('owner', 'get', `/${id}`).expect(200);
    }
  });
});
