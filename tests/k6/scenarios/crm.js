import { check } from 'k6';
import { jsonOrNull, makeRequest } from '../utils/api.js';

const headers = (token, tenantId) => ({ Authorization: `Bearer ${token}`, 'x-tenant-id': tenantId });

// CRM lifecycle: pipeline with stages, a deal moved across stages, a lead converted to account + contact.
export function crmFlow(token, tenantId, index) {
  const h = headers(token, tenantId);
  const suffix = `${index}-${__VU}-${__ITER}`;
  const post = (path, body) => jsonOrNull(makeRequest('POST', path, body, h));

  const pipeline = post('/crm/pipelines', { name: `Sales ${suffix}` });
  check(pipeline, { 'pipeline created': (p) => p && p.id });
  if (!pipeline || !pipeline.id) return;
  const open = post('/crm/stages', { pipelineId: pipeline.id, name: 'Open', position: 0 });
  const won = post('/crm/stages', { pipelineId: pipeline.id, name: 'Won', position: 1, isWon: true });
  if (!open || !won) return;

  const deal = post('/crm/deals', { title: `Deal ${suffix}`, pipelineId: pipeline.id, stageId: open.id, amountMinor: '250000', currency: 'INR' });
  check(deal, { 'deal created': (d) => d && d.id && d.amountMinor === '250000' });
  if (deal && deal.id) {
    const moved = makeRequest('POST', `/crm/deals/${deal.id}/move`, { stageId: won.id }, h);
    check(moved, { 'deal moved': (r) => r && r.status === 201 });
  }
  makeRequest('GET', `/crm/pipelines/${pipeline.id}/board`, null, h);

  const lead = post('/crm/leads', { name: `Lead ${suffix}`, company: `Company ${suffix}`, email: `lead-${suffix}@example.test` });
  check(lead, { 'lead created': (l) => l && l.id });
  if (lead && lead.id) {
    const conv = makeRequest('POST', `/crm/leads/${lead.id}/convert`, {}, h);
    check(conv, { 'lead converted': (r) => r && r.status === 201 });
  }
  makeRequest('GET', '/crm/accounts?search=Company', null, h);
  makeRequest('GET', '/crm/contacts', null, h);
}
