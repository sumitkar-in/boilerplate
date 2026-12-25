import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { EventRegistry } from '../src/core/events/event-registry.service';
import { OutboxRelayService } from '../src/core/events/outbox-relay.service';
import { FeatureFlagsService } from '../src/core/feature-flags/feature-flags.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

const features = [
  'people',
  'employees',
  'onboarding',
  'notifications',
  'calendar',
];

describe('Onboarding (e2e)', () => {
  let app: INestApplication;
  let tenant: TestTenant;
  let other: TestTenant;
  let admin: string;
  let hire: string;
  let employeeId: string;
  let templateId: string;
  let journeyId: string;
  const http = () => request(app.getHttpServer());
  const call = (
    token: string,
    method: 'get' | 'post' | 'put' | 'patch',
    path: string,
    body?: object,
  ) => {
    const r = http()
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${token}`);
    return body ? r.send(body) : r;
  };
  const me = (method: 'get' | 'post' | 'put', path: string, body?: object) =>
    call(hire, method, `/onboarding/me${path}`, body);
  const hr = (
    method: 'get' | 'post' | 'put' | 'patch',
    path: string,
    body?: object,
  ) => call(admin, method, `/onboarding${path}`, body);
  const signIn = async (slug: string, email: string, password: string) =>
    (
      await http()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features });
    other = await provisionTestTenant({ features });
    admin = await signIn(tenant.slug, tenant.ownerEmail, tenant.ownerPassword);
    employeeId = (
      await call(admin, 'post', '/employees', {
        name: 'Asha Rao',
        email: `asha-${tenant.slug}@e2e.test`,
        phone: '+10000000000',
      }).expect(201)
    ).body.id as string;
  });
  afterAll(async () => {
    await teardownTestTenant(other);
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('starts one onboarding per person from a checklist', async () => {
    const step = (title: string, assignedTo: string) => ({
      title,
      assignedTo,
      kind: 'other',
      dueDays: -1,
    });
    templateId = (
      await hr('post', '/templates', {
        name: 'Engineer',
        tasks: [step('Fill your details', 'new_hire'), step('Laptop', 'hr')],
      }).expect(201)
    ).body.id as string;
    const start = { employeeId, templateId, joiningDate: '2026-04-01' };
    journeyId = (await hr('post', '/journeys', start).expect(201)).body
      .id as string;
    await hr('post', '/journeys', start).expect(409);
    const journey = (await hr('get', `/journeys/${journeyId}`).expect(200))
      .body;
    expect(journey.tasks.map((t: { dueOn: string }) => t.dueOn)).toEqual([
      '2026-03-31',
      '2026-03-31',
    ]);
    expect(journey.access).toEqual({
      status: 'invited',
      linked: false,
      userId: null,
    });
  });

  it('lets the new hire join by invitation and see only their own steps', async () => {
    const { link } = (
      await hr('post', `/journeys/${journeyId}/invite`, {}).expect(201)
    ).body as { link: string };
    const token = new URL(link).searchParams.get('token');
    hire = (
      await http()
        .post('/api/v1/auth/invites/accept')
        .set('x-tenant-id', tenant.slug)
        .send({ token, password: 'HirePass1!' })
        .expect(201)
    ).body.accessToken as string;
    const { rows } = (await me('get', '/tasks').expect(200)).body as {
      rows: Array<{ title: string }>;
    };
    expect(rows.map((r) => r.title)).toEqual(['Fill your details']);
    await call(hire, 'get', '/onboarding/journeys').expect(403);
    await call(hire, 'post', `/onboarding/journeys/${journeyId}/invite`).expect(
      403,
    );
    const journey = (await hr('get', `/journeys/${journeyId}`)).body;
    const laptop = journey.tasks[1].id as string;
    await me('post', `/tasks/${laptop}/done`).expect(404);
  });

  it('collects details, and holds a tax number until someone else approves', async () => {
    await me('put', '/address', {
      kind: 'current',
      line1: '1 Main Road',
      city: 'Pune',
      country: 'IN',
    }).expect(200);
    await me('post', '/identifier-requests', {
      kind: 'tax_id',
      value: 'nonsense',
    }).expect(400);
    await me('post', '/identifier-requests', {
      kind: 'tax_id',
      value: 'ABCDE1234F',
    }).expect(201);
    const identifiers = () =>
      call(admin, 'get', `/people/profiles/${employeeId}/identifiers`).expect(
        200,
      );
    expect(JSON.stringify((await identifiers()).body)).not.toContain('234F');
    const { rows } = (await hr('get', '/identifier-requests').expect(200)).body;
    expect(JSON.stringify(rows)).not.toContain('ABCDE1234F');
    expect(rows[0].masked).toContain('234F');
    const full = await hr('get', `/identifier-requests/${rows[0].id}/value`);
    expect(full.body.value).toBe('ABCDE1234F');
    await call(
      hire,
      'get',
      `/onboarding/identifier-requests/${rows[0].id}/value`,
    ).expect(403);
    await hr('post', `/identifier-requests/${rows[0].id}/decision`, {
      decision: 'approved',
    }).expect(201);
    expect(JSON.stringify((await identifiers()).body)).toContain('234F');
  });

  it('leaves a replacement of bank details to a second approval', async () => {
    const enter = async (value: string) => {
      const { id } = (
        await me('post', '/identifier-requests', {
          kind: 'bank_account',
          value,
        }).expect(201)
      ).body as { id: string };
      return (
        await hr('post', `/identifier-requests/${id}/decision`, {
          decision: 'approved',
        }).expect(201)
      ).body.status as string;
    };
    expect(await enter('123456789012')).toBe('approved');
    expect(await enter('999999999999')).toBe('forwarded');
  });

  it('takes a document from the new hire and records HR checking it', async () => {
    await call(hire, 'post', '/onboarding/me/documents')
      .field('category', 'identity')
      .field('title', 'ID proof')
      .attach('file', Buffer.from('%PDF-1.4 test'), {
        filename: 'id.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    const files = (
      await hr('get', `/employees/${employeeId}/documents`).expect(200)
    ).body.rows as Array<{ id: string }>;
    await hr(
      'put',
      `/employees/${employeeId}/documents/${files[0].id}/review`,
      { decision: 'approved' },
    ).expect(200);
    const mine = (await me('get', '/documents').expect(200)).body.rows;
    expect(mine[0].decision).toBe('approved');
  });

  it('issues a letter whose text is fixed, and records its acceptance', async () => {
    const template = { kind: 'offer', name: 'Offer' };
    await hr('post', '/letter-templates', {
      ...template,
      body: 'You get {{salary}}',
    }).expect(400);
    const letterTemplate = (
      await hr('post', '/letter-templates', {
        ...template,
        body: 'Dear {{employee.name}}, welcome.',
      }).expect(201)
    ).body.id as string;
    const letter = (
      await hr('post', '/letters', {
        templateId: letterTemplate,
        employeeId,
      }).expect(201)
    ).body as { id: string; body: string };
    expect(letter.body).toBe('Dear Asha Rao, welcome.');
    await me('get', `/letters/${letter.id}/pdf`)
      .expect(200)
      .expect('Content-Type', /pdf/);
    await me('post', `/letters/${letter.id}/accept`, {
      name: 'Asha Rao',
    }).expect(201);
    await hr('post', `/letters/${letter.id}/withdraw`).expect(409);
  });

  it('records who accepted a published policy, and freezes its text', async () => {
    const text = { kind: 'handbook', title: 'Handbook', body: 'Be kind.' };
    const id = (await hr('post', '/policies', text).expect(201)).body
      .id as string;
    await hr('post', `/policies/${id}/publish`).expect(201);
    await hr('put', `/policies/${id}`, text).expect(409);
    await me('post', `/policies/${id}/acknowledge`, {
      name: 'Asha Rao',
    }).expect(201);
    const { rows } = (
      await hr('get', `/policies/${id}/acknowledgements`).expect(200)
    ).body;
    expect(rows).toHaveLength(1);
  });

  it('keeps the old policy in force while its next version is a draft', async () => {
    const published = (await hr('get', '/policies').expect(200)).body.rows[0];
    const next = (
      await hr('post', `/policies/${published.id}/revise`).expect(201)
    ).body as { id: string };
    await hr('post', `/policies/${published.id}/revise`).expect(409);
    const inForce = async () =>
      (await me('get', '/policies').expect(200)).body.rows.map(
        (p: { id: string }) => p.id,
      );
    expect(await inForce()).toEqual([published.id]);
    await hr('post', `/policies/${next.id}/publish`).expect(201);
    expect(await inForce()).toEqual([next.id]);
  });

  it('completes when the last required step is done', async () => {
    const journey = (await hr('get', `/journeys/${journeyId}`)).body;
    await me('post', `/tasks/${journey.tasks[0].id}/done`).expect(201);
    await hr('patch', `/tasks/${journey.tasks[1].id}`, {
      status: 'done',
    }).expect(200);
    expect((await hr('get', `/journeys/${journeyId}`)).body.status).toBe(
      'completed',
    );
  });

  it("hides HR's own files from the person they are about", async () => {
    await call(admin, 'post', `/people/profiles/${employeeId}/documents`)
      .field('category', 'identity')
      .field('title', 'Background check')
      .attach('file', Buffer.from('%PDF-1.4 hr'), {
        filename: 'check.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    const mine = (await me('get', '/documents').expect(200)).body.rows;
    expect(JSON.stringify(mine)).not.toContain('Background check');
  });

  it('leaves optional steps open after the journey closes', async () => {
    const step = (title: string, isRequired: boolean) => ({
      title,
      isRequired,
      assignedTo: 'new_hire',
      kind: 'other',
      dueDays: 0,
    });
    const template = (
      await hr('post', '/templates', {
        name: 'Mixed',
        tasks: [step('Must', true), step('May', false)],
      }).expect(201)
    ).body.id as string;
    const id = (
      await hr('post', '/journeys', {
        employeeId,
        templateId: template,
        joiningDate: '2026-05-01',
      }).expect(201)
    ).body.id as string;
    const [must, may] = (await hr('get', `/journeys/${id}`)).body.tasks;
    await me('post', `/tasks/${must.id}/done`).expect(201);
    expect((await hr('get', `/journeys/${id}`)).body.status).toBe('completed');
    await me('post', `/tasks/${may.id}/done`).expect(201);
    await hr('patch', `/tasks/${must.id}`, { status: 'pending' }).expect(409);
  });

  it('emails the new hire a welcome and an assignee their step', async () => {
    const sent: Array<{ to: string; subject: string }> = [];
    const mail = jest
      .spyOn(app.get(NotificationsService), 'sendEmail')
      .mockImplementation((_t, to, subject) => {
        sent.push({ to, subject });
        return Promise.resolve('') as never;
      });
    const relay = new OutboxRelayService(
      app.get(TenantDbService),
      app.get(EventRegistry),
      app.get(FeatureFlagsService),
      app.get(ConfigService),
    );
    const members = (await call(admin, 'get', '/tenants/members').expect(200))
      .body.rows as Array<{ userId: string; email: string }>;
    const owner = members.find((m) => m.email === tenant.ownerEmail)!;
    const template = (
      await hr('post', '/templates', {
        name: 'Mail',
        tasks: [
          { title: 'Badge', assignedTo: 'hr', kind: 'other', dueDays: 0 },
        ],
      }).expect(201)
    ).body.id as string;
    const id = (
      await hr('post', '/journeys', {
        employeeId,
        templateId: template,
        joiningDate: '2026-06-01',
      }).expect(201)
    ).body.id as string;
    const [task] = (await hr('get', `/journeys/${id}`)).body.tasks;
    await hr('patch', `/tasks/${task.id}`, {
      assigneeUserId: owner.userId,
    }).expect(200);
    await relay.drainTenant({
      id: tenant.tenantId,
      schemaName: tenant.schemaName,
    });
    mail.mockRestore();
    expect(sent).toContainEqual({
      to: `asha-${tenant.slug}@e2e.test`,
      subject: 'Welcome aboard',
    });
    expect(sent).toContainEqual({
      to: tenant.ownerEmail,
      subject: 'Onboarding task: Badge',
    });
    // One person has one running onboarding, so close this one.
    await hr('post', `/journeys/${id}/cancel`).expect(201);
  });

  it('puts an induction session in the calendar, moves it and cancels it', async () => {
    const step = (kind: string) => ({
      title: `Session ${kind}`,
      kind,
      assignedTo: 'hr',
      dueDays: 0,
    });
    const template = (
      await hr('post', '/templates', {
        name: 'Induction',
        tasks: [step('induction'), step('other')],
      }).expect(201)
    ).body.id as string;
    const id = (
      await hr('post', '/journeys', {
        employeeId,
        templateId: template,
        joiningDate: '2026-07-01',
      }).expect(201)
    ).body.id as string;
    const [induction, other] = (await hr('get', `/journeys/${id}`)).body.tasks;
    const at = (day: string) => ({
      startsAt: `${day}T09:00:00.000Z`,
      endsAt: `${day}T10:00:00.000Z`,
      location: 'Room 1',
      attendeeUserIds: [] as string[],
    });
    const path = `/tasks/${induction.id}/session`;
    await hr('put', `/tasks/${other.id}/session`, at('2026-07-01')).expect(400);
    await hr('put', path, {
      ...at('2026-07-01'),
      attendeeUserIds: ['00000000-0000-4000-8000-000000000000'],
    }).expect(400);
    const first = (await hr('put', path, at('2026-07-01')).expect(200)).body;
    const second = (await hr('put', path, at('2026-07-02')).expect(200)).body;
    expect(second.calendarEventId).toBe(first.calendarEventId);
    await hr('patch', `/tasks/${induction.id}`, { startsAt: null }).expect(409);
    // The new joiner is an attendee and can see it.
    const event = async () =>
      (
        await call(hire, 'get', `/calendar/${first.calendarEventId}`).expect(
          200,
        )
      ).body;
    expect((await event()).attendees).toHaveLength(1);
    expect((await event()).startAt).toContain('2026-07-02');
    await hr('post', `/journeys/${id}/cancel`).expect(201);
    expect((await event()).status).toBe('cancelled');
  });

  it('keeps another tenant out', async () => {
    const outsider = await signIn(
      other.slug,
      other.ownerEmail,
      other.ownerPassword,
    );
    await call(outsider, 'get', `/onboarding/journeys/${journeyId}`).expect(
      404,
    );
    await call(outsider, 'get', '/onboarding/me/personal').expect(409);
  });
});
