import { check } from 'k6';
import { jsonOrNull, makeRequest } from '../utils/api.js';

const headers = (token, tenantId) => ({ Authorization: `Bearer ${token}`, 'x-tenant-id': tenantId });

// Chart of accounts lifecycle: install the default chart, add a ledger under Bank, edit, delete.
export function accountingChartFlow(token, tenantId, index) {
  const h = headers(token, tenantId);
  const seed = makeRequest('POST', '/accounting/chart/seed-default', null, h);
  check(seed, { 'default chart installed': (r) => r && r.status === 201 });

  makeRequest('GET', '/accounting/chart/tree', null, h);

  const bank = jsonOrNull(makeRequest('GET', '/accounting/groups?search=Bank', null, h));
  const group = bank && bank.rows && bank.rows.find((g) => g.name === 'Bank');
  if (!group) return;

  const suffix = `${index}-${__VU}-${__ITER}`;
  const ledger = jsonOrNull(
    makeRequest('POST', '/accounting/ledgers', { name: `Bank ${suffix}`, code: `K6-${suffix}`, nature: 'asset', groupId: group.id }, h),
  );
  check(ledger, { 'ledger created': (l) => l && l.id });
  if (!ledger || !ledger.id) return;

  const upd = makeRequest('PATCH', `/accounting/ledgers/${ledger.id}`, { name: `Bank renamed ${suffix}` }, h);
  check(upd, { 'ledger updated': (r) => r && r.status === 200 });
  makeRequest('GET', '/accounting/ledgers?search=K6-', null, h);
  const del = makeRequest('DELETE', `/accounting/ledgers/${ledger.id}`, null, h);
  check(del, { 'ledger deleted': (r) => r && r.status === 200 });
}

// Voucher types and series: install defaults, preview the next number, add and remove a custom series.
export function accountingNumberingFlow(token, tenantId, index) {
  const h = headers(token, tenantId);
  const seed = makeRequest('POST', '/accounting/voucher-types/seed-default', null, h);
  check(seed, { 'default voucher types installed': (r) => r && r.status === 201 });

  const types = jsonOrNull(makeRequest('GET', '/accounting/voucher-types?search=JV', null, h));
  const jv = types && types.rows && types.rows.find((t) => t.code === 'JV');
  if (!jv) return;

  const suffix = `${index}-${__VU}-${__ITER}`;
  const series = jsonOrNull(
    makeRequest('POST', '/accounting/series', { voucherTypeId: jv.id, code: `JV-K6-${suffix}`, name: `K6 ${suffix}`, prefixTemplate: 'K6/{PERIOD}/' }, h),
  );
  check(series, { 'series created': (s) => s && s.id });
  if (!series || !series.id) return;

  const preview = makeRequest('GET', `/accounting/series/${series.id}/preview?date=2026-06-01`, null, h);
  check(preview, { 'series previewed': (r) => r && r.status === 200 });
  const del = makeRequest('DELETE', `/accounting/series/${series.id}`, null, h);
  check(del, { 'series deleted': (r) => r && r.status === 200 });
}

// Posting engine: set the base currency, post a 10-line voucher (p95 target 50 ms server side), replay it, reverse it.
export function accountingPostingFlow(token, tenantId, index) {
  const h = headers(token, tenantId);
  const suffix = `${index}-${__VU}-${__ITER}`;
  makeRequest('PUT', '/accounting/settings/base-currency', { currency: 'INR' }, h);
  const ledgers = jsonOrNull(makeRequest('GET', '/accounting/ledgers?search=SYS-&limit=50', null, h));
  const find = (code) => ledgers && ledgers.rows && ledgers.rows.find((l) => l.code === code);
  const debit = find('SYS-SUSPENSE');
  const credit = find('SYS-ROUND-OFF');
  const type = jsonOrNull(makeRequest('GET', '/accounting/voucher-types?search=JV', null, h));
  const jv = type && type.rows && type.rows.find((t) => t.code === 'JV');
  if (!debit || !credit || !jv) return;

  const lines = [];
  for (let i = 0; i < 9; i++) lines.push({ ledgerId: debit.id, side: 'debit', minor: '1000' });
  lines.push({ ledgerId: credit.id, side: 'credit', minor: '9000' });
  const body = { voucherTypeId: jv.id, voucherDate: '2026-06-01', currency: 'INR', narration: `k6 ${suffix}`, idempotencyKey: `k6-post-${suffix}`, lines };

  makeRequest('GET', '/accounting/periods', null, h);
  makeRequest('GET', '/accounting/parties?limit=20', null, h);
  makeRequest('GET', '/accounting/bills?limit=20', null, h);
  makeRequest('GET', '/accounting/settlements?limit=20', null, h);
  makeRequest('GET', '/accounting/reports/ageing', null, h);
  makeRequest('GET', '/accounting/reports/day-book?limit=20', null, h);
  makeRequest('GET', '/accounting/reports/trial-balance', null, h);
  const posted = makeRequest('POST', '/accounting/vouchers', body, h);
  check(posted, { 'voucher posted': (r) => r && r.status === 201 });
  const voucher = jsonOrNull(posted);
  if (!voucher || !voucher.id) return;
  const replay = jsonOrNull(makeRequest('POST', '/accounting/vouchers', body, h));
  check(replay, { 'retry replays the same voucher': (v) => v && v.id === voucher.id && v.replayed === true });
  const rev = makeRequest('POST', `/accounting/vouchers/${voucher.id}/reverse`, { idempotencyKey: `k6-rev-${suffix}` }, h);
  check(rev, { 'voucher reversed': (r) => r && r.status === 201 });
}

// Tax: install the sample preset, set the company jurisdiction, preview 18% within and between jurisdictions.
// Preview posts nothing. Needs the default chart (the chart flow seeds it first).
export function accountingTaxFlow(token, tenantId) {
  const h = headers(token, tenantId);
  const install = makeRequest('POST', '/accounting/tax/presets/install', null, h);
  check(install, { 'tax preset installed': (r) => r && (r.status === 201 || r.status === 200) });
  const setup = makeRequest('PUT', '/accounting/tax/settings', { country: 'IN', jurisdictionCode: '19' }, h);
  check(setup, { 'tax settings saved': (r) => r && r.status === 200 });

  const codes = jsonOrNull(makeRequest('GET', '/accounting/tax-codes?search=TAX-18', null, h));
  const code = codes && codes.rows && codes.rows.find((c) => c.code === 'TAX-18');
  if (!code) return;
  makeRequest('GET', `/accounting/tax-rates?taxCodeId=${code.id}`, null, h);

  const body = { taxCodeId: code.id, date: '2026-06-01', currency: 'INR', lines: [{ amountMinor: '100000' }] };
  const within = jsonOrNull(makeRequest('POST', '/accounting/tax/preview', { ...body, customerJurisdiction: '19' }, h));
  check(within, { 'within: 18% tax, two parts': (p) => !!p && JSON.stringify(p).includes('18000') && JSON.stringify(p).includes('9000') });
  const between = jsonOrNull(makeRequest('POST', '/accounting/tax/preview', { ...body, customerJurisdiction: '29' }, h));
  check(between, { 'between: integrated 18000': (p) => !!p && JSON.stringify(p).includes('18000') });
  makeRequest('GET', '/accounting/tax/lines?limit=20', null, h);
}

// Drafts and exports: save a draft, edit it, post it from the draft, then queue a report export.
// Approval is left off, so the other posting flows keep working. Needs the posting flow's set-up.
export function accountingDraftFlow(token, tenantId, index) {
  const h = headers(token, tenantId);
  const ledgers = jsonOrNull(makeRequest('GET', '/accounting/ledgers?search=SYS-&limit=50', null, h));
  const find = (code) => ledgers && ledgers.rows && ledgers.rows.find((l) => l.code === code);
  const debit = find('SYS-SUSPENSE');
  const credit = find('SYS-ROUND-OFF');
  const type = jsonOrNull(makeRequest('GET', '/accounting/voucher-types?search=JV', null, h));
  const jv = type && type.rows && type.rows.find((t) => t.code === 'JV');
  if (!debit || !credit || !jv) return;

  const body = {
    voucherTypeId: jv.id,
    voucherDate: '2026-06-01',
    currency: 'INR',
    narration: `k6 draft ${index}-${__VU}-${__ITER}`,
    lines: [
      { ledgerId: debit.id, side: 'debit', minor: '500' },
      { ledgerId: credit.id, side: 'credit', minor: '500' },
    ],
  };
  const draft = jsonOrNull(makeRequest('POST', '/accounting/voucher-drafts', body, h));
  check(draft, { 'draft saved': (d) => d && d.status === 'draft' });
  if (!draft || !draft.id) return;
  makeRequest('PUT', `/accounting/voucher-drafts/${draft.id}`, body, h);
  makeRequest('GET', '/accounting/voucher-drafts?limit=20', null, h);
  const posted = jsonOrNull(makeRequest('POST', `/accounting/voucher-drafts/${draft.id}/post`, null, h));
  check(posted, { 'draft posted': (d) => d && d.status === 'posted' });
  if (posted && posted.voucherId) {
    makeRequest('GET', `/accounting/attachments?subjectType=voucher&subjectId=${posted.voucherId}`, null, h);
  }
  const job = jsonOrNull(makeRequest('POST', '/accounting/csv/export', { resource: 'trial-balance', format: 'xlsx' }, h));
  check(job, { 'export queued': (j) => j && j.jobId });
  if (job && job.jobId) makeRequest('GET', `/accounting/csv/jobs/${job.jobId}`, null, h);
}

// The reads behind the dashboard and report pages. Needs the posting flow's set-up.
export function accountingReportFlow(token, tenantId) {
  const h = headers(token, tenantId);
  const range = 'from=2026-04-01&to=2027-03-31';
  const reads = [
    `/accounting/reports/dashboard?${range}`,
    `/accounting/reports/ratios?${range}`,
    `/accounting/reports/day-book?${range}&groupBy=month`,
    `/accounting/reports/day-book?${range}&kind=journal`,
    `/accounting/reports/profit-loss?${range}`,
    `/accounting/expense-entries/report?${range}`,
    '/accounting/petty-cash',
    '/accounting/budgets',
    '/accounting/recurring',
    '/accounting/report-schedules',
    '/accounting/approvals',
    '/approvals/delegations',
  ];
  for (const url of reads) {
    const res = makeRequest('GET', url, null, h);
    check(res, { 'accounting read ok': (r) => r && r.status === 200 });
  }
}
