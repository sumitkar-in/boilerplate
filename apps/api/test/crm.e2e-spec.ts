import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('CRM (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let pool: Pool;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const patch = (url: string, body: object) =>
    auth(api().patch(`/api/v1${url}`)).send(body);

  let pipelineId: string;
  let stages: { open: string; negotiation: string; won: string; lost: string };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['crm'] });
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const login = await api()
      .post('/api/v1/auth/login')
      .set('x-tenant-id', tenant.slug)
      .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
      .expect(201);
    token = login.body.accessToken;

    pipelineId = (
      await post('/crm/pipelines', { name: 'Sales', isDefault: true }).expect(
        201,
      )
    ).body.id;
    const mk = async (name: string, position: number, extra = {}) =>
      (
        await post('/crm/stages', {
          pipelineId,
          name,
          position,
          ...extra,
        }).expect(201)
      ).body.id as string;
    stages = {
      open: await mk('Qualified', 0),
      negotiation: await mk('Negotiation', 1, { probability: 60 }),
      won: await mk('Won', 2, { isWon: true, probability: 100 }),
      lost: await mk('Lost', 3, { isLost: true }),
    };
  });

  afterAll(async () => {
    await pool.end();
    await teardownTestTenant(tenant);
    await app.close();
  });

  describe('accounts, contacts, validation', () => {
    it('creates, lists with the envelope, updates and deletes an account', async () => {
      const created = await post('/crm/accounts', {
        name: 'Acme Ltd',
        email: 'ops@acme.test',
      }).expect(201);
      const list = await get('/crm/accounts?search=Acme').expect(200);
      expect(list.body).toMatchObject({ total: 1, limit: 50, offset: 0 });
      expect(list.body.rows[0].id).toBe(created.body.id);
      await patch(`/crm/accounts/${created.body.id}`, {
        industry: 'Manufacturing',
      }).expect(200);
      expect(
        (await get(`/crm/accounts/${created.body.id}`).expect(200)).body
          .industry,
      ).toBe('Manufacturing');
      await auth(
        api().delete(`/api/v1/crm/accounts/${created.body.id}`),
      ).expect(200);
      await get(`/crm/accounts/${created.body.id}`).expect(404);
    });

    it('validates input and strips nothing silently', async () => {
      await post('/crm/accounts', {}).expect(400);
      await post('/crm/accounts', { name: 'X', email: 'nope' }).expect(400);
      await post('/crm/accounts', {
        name: 'X',
        accountingPartyId: '00000000-0000-4000-8000-000000000000',
      }).expect(400);
      await post('/crm/stages', {
        pipelineId,
        name: 'Bad',
        probability: 101,
      }).expect(400);
      await get('/crm/accounts/not-a-uuid').expect(400);
    });

    it('links a contact to an account', async () => {
      const account = (
        await post('/crm/accounts', { name: 'Linked Co' }).expect(201)
      ).body;
      const contact = await post('/crm/contacts', {
        name: 'Ada',
        accountId: account.id,
      }).expect(201);
      expect(contact.body.accountId).toBe(account.id);
    });
  });

  describe('deals and the kanban board', () => {
    const deal = (title: string, amountMinor = '100000') =>
      post('/crm/deals', {
        title,
        pipelineId,
        stageId: stages.open,
        amountMinor,
        currency: 'INR',
      }).expect(201);

    it('returns amounts as strings, never numbers or bigint', async () => {
      const res = await deal('Money check', '9007199254740993');
      expect(res.body.amountMinor).toBe('9007199254740993');
      expect(typeof res.body.amountMinor).toBe('string');
      await post('/crm/deals', {
        title: 'x',
        pipelineId,
        stageId: stages.open,
        amountMinor: 12.5,
        currency: 'INR',
      }).expect(400);
      await post('/crm/deals', {
        title: 'x',
        pipelineId,
        stageId: stages.open,
        amountMinor: '1',
        currency: 'XXX',
      }).expect(400);
    });

    it('orders cards by rank, supports drag and drop, and totals per currency', async () => {
      const a = (await deal('A', '100')).body.id as string;
      const b = (await deal('B', '200')).body.id as string;
      const c = (await deal('C', '300')).body.id as string;
      const titles = async (stageId: string) =>
        (
          await get(`/crm/pipelines/${pipelineId}/board`).expect(200)
        ).body.stages
          .find((s: { id: string }) => s.id === stageId)
          .deals.map((d: { title: string }) => d.title)
          .filter((t: string) => ['A', 'B', 'C'].includes(t));
      expect(await titles(stages.open)).toEqual(['A', 'B', 'C']);

      await post(`/crm/deals/${c}/move`, {
        stageId: stages.open,
        afterId: a,
      }).expect(201);
      expect(await titles(stages.open)).toEqual(['A', 'C', 'B']);
      await post(`/crm/deals/${b}/move`, {
        stageId: stages.open,
        beforeId: a,
      }).expect(201);
      expect(await titles(stages.open)).toEqual(['B', 'A', 'C']);

      const moved = await post(`/crm/deals/${a}/move`, {
        stageId: stages.negotiation,
      }).expect(201);
      expect(moved.body.status).toBe('open');
      const board = (
        await get(`/crm/pipelines/${pipelineId}/board`).expect(200)
      ).body;
      const neg = board.stages.find(
        (s: { id: string }) => s.id === stages.negotiation,
      );
      expect(neg.totals).toEqual([{ currency: 'INR', minor: '100' }]);
    });

    it('derives status from the stage and enforces the workflow', async () => {
      const id = (await deal('Workflow')).body.id as string;
      expect(
        (
          await post(`/crm/deals/${id}/move`, { stageId: stages.won }).expect(
            201,
          )
        ).body.status,
      ).toBe('won');
      await post(`/crm/deals/${id}/move`, { stageId: stages.lost }).expect(400); // won -> lost not allowed
      expect(
        (
          await post(`/crm/deals/${id}/move`, { stageId: stages.open }).expect(
            201,
          )
        ).body.status,
      ).toBe('open');
      await patch(`/crm/deals/${id}`, {
        pipelineId: '00000000-0000-4000-8000-000000000000',
      }).expect(400);
    });

    it('rejects a stage from another pipeline', async () => {
      const other = (
        await post('/crm/pipelines', { name: 'Other' }).expect(201)
      ).body.id as string;
      const foreign = (
        await post('/crm/stages', {
          pipelineId: other,
          name: 'Foreign',
        }).expect(201)
      ).body.id as string;
      await post('/crm/deals', {
        title: 'x',
        pipelineId,
        stageId: foreign,
        currency: 'INR',
      }).expect(400);
    });
  });

  describe('leads and conversion', () => {
    it('enforces lead status transitions and blocks setting converted directly', async () => {
      const lead = (
        await post('/crm/leads', {
          name: 'Grace',
          email: 'grace@example.test',
          company: 'Navy',
        }).expect(201)
      ).body;
      expect(lead.status).toBe('new');
      await patch(`/crm/leads/${lead.id}`, { status: 'lost' }).expect(200);
      await patch(`/crm/leads/${lead.id}`, { status: 'qualified' }).expect(400); // lost -> qualified
      await patch(`/crm/leads/${lead.id}`, { status: 'converted' }).expect(400); // not an allowed input value
    });

    it('converts atomically: account, contact, deal, status and an outbox event', async () => {
      const lead = (
        await post('/crm/leads', {
          name: 'Hopper',
          email: 'hopper@example.test',
          company: 'Compilers Inc',
        }).expect(201)
      ).body;
      const res = await post(`/crm/leads/${lead.id}/convert`, {
        deal: {
          title: 'First order',
          pipelineId,
          stageId: stages.open,
          amountMinor: '250000',
          currency: 'INR',
        },
      }).expect(201);
      expect(res.body.account.name).toBe('Compilers Inc');
      expect(res.body.contact.accountId).toBe(res.body.account.id);
      expect(res.body.deal.amountMinor).toBe('250000');
      expect(res.body.lead).toMatchObject({
        status: 'converted',
        convertedAccountId: res.body.account.id,
      });

      const { rows } = await pool.query(
        `SELECT event_type, payload FROM "${tenant.schemaName}".event_outbox WHERE payload->>'leadId' = $1`,
        [lead.id],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].event_type).toBe('crm.lead.converted');
      expect(rows[0].payload).toEqual({
        leadId: lead.id,
        accountId: res.body.account.id,
        contactId: res.body.contact.id,
        dealId: res.body.deal.id,
      });
      expect(JSON.stringify(rows[0].payload)).not.toContain(
        'hopper@example.test',
      ); // ids only, no PII

      await post(`/crm/leads/${lead.id}/convert`, {}).expect(409);
    });

    it('rolls back everything when conversion fails (bad stage)', async () => {
      const lead = (
        await post('/crm/leads', { name: 'Rollback Rita' }).expect(201)
      ).body;
      await post(`/crm/leads/${lead.id}/convert`, {
        accountName: 'Should Not Exist Co',
        deal: {
          title: 'x',
          pipelineId,
          stageId: '00000000-0000-4000-8000-000000000000',
          amountMinor: '1',
          currency: 'INR',
        },
      }).expect(404);
      expect((await get(`/crm/leads/${lead.id}`).expect(200)).body.status).toBe(
        'new',
      );
      expect(
        (await get('/crm/accounts?search=Should Not Exist').expect(200)).body
          .total,
      ).toBe(0);
      const { rows } = await pool.query(
        `SELECT 1 FROM "${tenant.schemaName}".event_outbox WHERE payload->>'leadId' = $1`,
        [lead.id],
      );
      expect(rows).toHaveLength(0);
    });
  });

  describe('activities, notes, CSV', () => {
    it('attaches activities and notes to an entity and records the author', async () => {
      const account = (
        await post('/crm/accounts', { name: 'Timeline Co' }).expect(201)
      ).body;
      await post('/crm/activities', {
        type: 'call',
        subject: 'Intro call',
        entityType: 'account',
        entityId: account.id,
      }).expect(201);
      const note = (
        await post('/crm/notes', {
          body: 'Prefers email',
          entityType: 'account',
          entityId: account.id,
        }).expect(201)
      ).body;
      expect(note.createdBy).toBeTruthy();
      await post('/crm/notes', {
        body: 'x',
        entityType: 'spaceship',
        entityId: account.id,
      }).expect(400);
      const f = encodeURIComponent(
        JSON.stringify([
          { field: 'entityId', operator: 'equals', value: account.id },
        ]),
      );
      const filtered = await get(
        `/crm/activities?filters=${f}&sortBy=createdAt&sortDir=desc`,
      ).expect(200);
      expect(filtered.body.total).toBe(1);
      const list = await get('/crm/activities?search=Intro').expect(200);
      expect(list.body.rows[0]).toMatchObject({
        entityId: account.id,
        entityType: 'account',
      });
    });

    it('enqueues CSV jobs in the worker queue and reports status', async () => {
      const job = await post('/crm/csv/import', {
        resource: 'leads',
        csv: 'name,email\nCsv Lead,csv@example.test',
      }).expect(201);
      expect(job.body.jobId).toBeTruthy();
      const status = await get(`/crm/csv/jobs/${job.body.jobId}`).expect(200);
      expect(['waiting', 'active', 'completed', 'delayed']).toContain(
        status.body.state,
      );
      await post('/crm/csv/import', { resource: 'deals', csv: 'x' }).expect(
        400,
      ); // deals are export-only
      await get('/crm/csv/jobs/999999999').expect(404);
    });
  });

  it('is gated by the crm feature key', async () => {
    const other = await provisionTestTenant({ features: [] });
    try {
      const login = await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', other.slug)
        .send({ email: other.ownerEmail, password: other.ownerPassword })
        .expect(201);
      const res = await api()
        .get('/api/v1/crm/accounts')
        .set('Authorization', `Bearer ${login.body.accessToken}`);
      expect([403, 404]).toContain(res.status);
    } finally {
      await teardownTestTenant(other);
    }
  });
});
