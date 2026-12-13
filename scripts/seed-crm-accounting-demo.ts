/**
 * Idempotent seed script for Demo tenant CRM (leads, pipeline, accounts, contacts, deals)
 * and Accounting (default chart, voucher types, base currency, parties, sales/purchase invoices, expenses).
 *
 * Run with: pnpm seed:demo
 */

const API_URL = process.env.API_URL || 'http://localhost:3000/api';
const TENANT_ID = process.env.DEMO_TENANT_ID || 'demo';
const ADMIN_EMAIL = process.env.DEMO_ADMIN_EMAIL || 'admin@demo.com';
const ADMIN_PASSWORD = process.env.DEMO_ADMIN_PASSWORD || 'password123';

async function api<T = unknown>(
  method: string,
  path: string,
  token?: string,
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-tenant-id': TENANT_ID,
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(`${method} ${path} -> ${res.status}: ${JSON.stringify(data)}`);
  }
  return data as T;
}

async function postIdempotent(
  path: string,
  token: string,
  body: unknown,
  label: string,
) {
  try {
    const res = await api<{ number: string; replayed?: boolean }>('POST', path, token, body);
    console.log(`${label}: ${res.number}${res.replayed ? ' (replayed)' : ''}`);
  } catch (err) {
    if (err instanceof Error && err.message.includes('-> 409:')) {
      console.log(`${label}: already exists`);
      return;
    }
    throw err;
  }
}

const DEMO_LEADS = [
  { name: 'Aarav Mehta', email: 'aarav@acmesolutions.in', phone: '+91 98201 11223', company: 'Acme Solutions', source: 'website', status: 'new' },
  { name: 'Priya Nair', email: 'priya@horizontech.io', phone: '+91 98450 22334', company: 'Horizon Tech', source: 'referral', status: 'contacted' },
  { name: 'Rohan Kapoor', email: 'rohan@veritasretail.com', phone: '+91 99100 33445', company: 'Veritas Retail', source: 'linkedin', status: 'qualified' },
  { name: 'Sneha Iyer', email: 'sneha@novalogistics.co', phone: '+91 97400 44556', company: 'Nova Logistics', source: 'inbound', status: 'qualified' },
  { name: 'Vikram Desai', email: 'vikram@zenithcloud.dev', phone: '+91 98111 55667', company: 'Zenith Cloud', source: 'event', status: 'contacted' },
  { name: 'Ananya Roy', email: 'ananya@crestmedia.in', phone: '+91 98300 66778', company: 'Crest Media', source: 'website', status: 'new' },
];

async function seedCrm(token: string) {
  const existingLeads = await api<{ rows: Array<{ email: string | null }> }>('GET', '/v1/crm/leads?limit=500', token);
  const existingEmails = new Set(existingLeads.rows.map((l) => l.email).filter(Boolean));

  let createdLeads = 0;
  for (const lead of DEMO_LEADS) {
    if (!existingEmails.has(lead.email)) {
      await api('POST', '/v1/crm/leads', token, lead);
      createdLeads++;
    }
  }
  console.log(`CRM leads: ${createdLeads} created (${existingLeads.rows.length} existing)`);

  const pipelines = await api<{ rows: Array<{ id: string; name: string }> }>('GET', '/v1/crm/pipelines?limit=50', token);
  let pipelineId = pipelines.rows[0]?.id;
  if (!pipelineId) {
    const created = await api<{ id: string }>('POST', '/v1/crm/pipelines', token, {
      name: 'Sales Pipeline',
      isDefault: true,
    });
    pipelineId = created.id;
    const stages = [
      { name: 'Qualification', position: 1, probability: 20, isWon: false, isLost: false },
      { name: 'Proposal', position: 2, probability: 50, isWon: false, isLost: false },
      { name: 'Negotiation', position: 3, probability: 80, isWon: false, isLost: false },
      { name: 'Closed Won', position: 4, probability: 100, isWon: true, isLost: false },
      { name: 'Closed Lost', position: 5, probability: 0, isWon: false, isLost: true },
    ];
    for (const s of stages) {
      await api('POST', '/v1/crm/stages', token, { ...s, pipelineId });
    }
    console.log('CRM pipeline + 5 stages created');
  }

  const accounts = await api<{ rows: Array<{ id: string; name: string }> }>('GET', '/v1/crm/accounts?limit=50', token);
  if (accounts.rows.length === 0) {
    const acc1 = await api<{ id: string }>('POST', '/v1/crm/accounts', token, {
      name: 'Acme Solutions Pvt Ltd',
      industry: 'SaaS',
      email: 'billing@acmesolutions.in',
      website: 'https://acmesolutions.in',
    });
    const acc2 = await api<{ id: string }>('POST', '/v1/crm/accounts', token, {
      name: 'Horizon Tech Systems',
      industry: 'FinTech',
      email: 'finance@horizontech.io',
      website: 'https://horizontech.io',
    });
    await api('POST', '/v1/crm/contacts', token, {
      name: 'Aarav Mehta',
      email: 'aarav@acmesolutions.in',
      title: 'VP Engineering',
      accountId: acc1.id,
    });
    await api('POST', '/v1/crm/contacts', token, {
      name: 'Priya Nair',
      email: 'priya@horizontech.io',
      title: 'Head of Operations',
      accountId: acc2.id,
    });
    const stageList = await api<{ rows: Array<{ id: string; pipelineId: string }> }>('GET', '/v1/crm/stages?limit=50', token);
    const firstStage = stageList.rows.find((s) => s.pipelineId === pipelineId);
    if (firstStage) {
      await api('POST', '/v1/crm/deals', token, {
        title: 'Acme Annual Enterprise License',
        accountId: acc1.id,
        pipelineId,
        stageId: firstStage.id,
        amountMinor: '4500000',
        currency: 'INR',
      });
      await api('POST', '/v1/crm/deals', token, {
        title: 'Horizon Q1 Onboarding',
        accountId: acc2.id,
        pipelineId,
        stageId: firstStage.id,
        amountMinor: '1850000',
        currency: 'INR',
      });
    }
    console.log('CRM sample accounts, contacts, and deals created');
  }
}

async function seedAccounting(token: string) {
  const tree = await api<unknown[]>('GET', '/v1/accounting/chart/tree', token);
  if (tree.length === 0) {
    await api('POST', '/v1/accounting/chart/seed-default', token);
    console.log('Accounting default chart seeded');
  }

  const vtypes = await api<{ rows: unknown[] }>('GET', '/v1/accounting/voucher-types?limit=50', token);
  if (vtypes.rows.length === 0) {
    await api('POST', '/v1/accounting/voucher-types/seed-default', token);
    console.log('Accounting default voucher types seeded');
  }

  const periods = await api<{ baseCurrency: string | null }>('GET', '/v1/accounting/periods', token);
  const currency = periods.baseCurrency ?? 'INR';
  if (!periods.baseCurrency) {
    await api('PUT', '/v1/accounting/settings/base-currency', token, { currency });
    console.log(`Accounting base currency set to ${currency}`);
  }

  const existingParties = await api<{
    rows: Array<{ id: string; code: string; kind: string; receivableLedgerId: string | null; payableLedgerId: string | null }>;
  }>('GET', '/v1/accounting/parties?limit=500', token);
  const partyByCode = new Map(existingParties.rows.map((p) => [p.code, p]));

  const desiredParties = [
    { code: 'C001', kind: 'customer', name: 'Acme Solutions Pvt Ltd', email: 'billing@acmesolutions.in' },
    { code: 'C002', kind: 'customer', name: 'Horizon Tech Systems', email: 'finance@horizontech.io' },
    { code: 'V001', kind: 'vendor', name: 'CloudHost Infrastructure', email: 'ap@cloudhost.in' },
    { code: 'V002', kind: 'vendor', name: 'OfficeMart Supplies', email: 'orders@officemart.in' },
  ];
  for (const p of desiredParties) {
    if (!partyByCode.has(p.code)) {
      const created = await api<{ id: string; code: string; kind: string; receivableLedgerId: string | null; payableLedgerId: string | null }>(
        'POST',
        '/v1/accounting/parties',
        token,
        p,
      );
      partyByCode.set(p.code, created);
    }
  }

  type TreeGroup = { id: string; name: string; nature: string; children?: TreeGroup[] };
  const treeNodes = await api<TreeGroup[]>('GET', '/v1/accounting/chart/tree', token);
  const flattenGroups = (nodes: TreeGroup[]): TreeGroup[] =>
    nodes.flatMap((n) => [n, ...(n.children ? flattenGroups(n.children) : [])]);
  const allGroups = flattenGroups(treeNodes);
  const groupFor = (nature: string, preferredName?: string) =>
    allGroups.find((g) => g.nature === nature && (!preferredName || g.name === preferredName)) ??
    allGroups.find((g) => g.nature === nature);

  const ledgersResp = await api<{
    rows: Array<{ id: string; code: string; name: string; nature: string; isSystem: boolean }>;
  }>('GET', '/v1/accounting/ledgers?limit=500&sortBy=code', token);
  const partyLedgers = new Set(
    Array.from(partyByCode.values()).flatMap((p) => [p.receivableLedgerId, p.payableLedgerId]),
  );
  const usable = ledgersResp.rows.filter((l) => !l.isSystem && !partyLedgers.has(l.id));
  let incomeLedger = usable.find((l) => l.nature === 'income');
  let expenseLedger = usable.find((l) => l.nature === 'expense');
  let cashOrBankLedger = usable.find((l) => l.nature === 'asset');

  if (!incomeLedger) {
    const g = groupFor('income', 'Revenue');
    if (g) {
      incomeLedger = await api('POST', '/v1/accounting/ledgers', token, {
        code: 'INC-4001',
        name: 'Consulting & SaaS Revenue',
        nature: 'income',
        groupId: g.id,
      });
    }
  }
  if (!expenseLedger) {
    const g = groupFor('expense', 'Operating Expenses');
    if (g) {
      expenseLedger = await api('POST', '/v1/accounting/ledgers', token, {
        code: 'EXP-5001',
        name: 'Cloud & Operating Expenses',
        nature: 'expense',
        groupId: g.id,
      });
    }
  }
  if (!cashOrBankLedger) {
    const g = groupFor('asset', 'Bank');
    if (g) {
      cashOrBankLedger = await api('POST', '/v1/accounting/ledgers', token, {
        code: 'BANK-1001',
        name: 'HDFC Current Account',
        nature: 'asset',
        groupId: g.id,
      });
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const due = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);

  if (incomeLedger && partyByCode.get('C001')) {
    await postIdempotent('/v1/accounting/invoices/sales', token, {
      date: today,
      dueDate: due,
      currency,
      partyId: partyByCode.get('C001')!.id,
      narration: 'Annual SaaS subscription — Acme Solutions',
      items: [{ ledgerId: incomeLedger.id, amountMinor: '2500000', narration: 'Enterprise Plan (12 months)' }],
      idempotencyKey: 'seed-demo-si-1',
    }, 'Sales invoice 1');
  }

  if (incomeLedger && partyByCode.get('C002')) {
    await postIdempotent('/v1/accounting/invoices/sales', token, {
      date: today,
      dueDate: due,
      currency,
      partyId: partyByCode.get('C002')!.id,
      narration: 'Q1 implementation & onboarding — Horizon Tech',
      items: [{ ledgerId: incomeLedger.id, amountMinor: '850000', narration: 'Onboarding services' }],
      idempotencyKey: 'seed-demo-si-2',
    }, 'Sales invoice 2');
  }

  if (expenseLedger && partyByCode.get('V001')) {
    await postIdempotent('/v1/accounting/invoices/purchase', token, {
      date: today,
      dueDate: due,
      currency,
      partyId: partyByCode.get('V001')!.id,
      billNo: 'CH-2026-104',
      narration: 'Cloud hosting & database cluster',
      items: [{ ledgerId: expenseLedger.id, amountMinor: '420000', narration: 'Managed Postgres & compute' }],
      idempotencyKey: 'seed-demo-pi-1',
    }, 'Purchase invoice 1');
  }

  if (expenseLedger && cashOrBankLedger) {
    await postIdempotent('/v1/accounting/expenses', token, {
      date: today,
      currency,
      paidFromLedgerId: cashOrBankLedger.id,
      narration: 'Team stationery & office supplies',
      items: [{ ledgerId: expenseLedger.id, amountMinor: '35000', narration: 'Supplies' }],
      idempotencyKey: 'seed-demo-exp-1',
    }, 'Expense 1');
  }

  // Branches
  const existingBranches = await api<{ rows: Array<{ id: string; code: string }> }>('GET', '/v1/org/branches?limit=500', token);
  const branchByCode = new Map(existingBranches.rows.map((b) => [b.code, b]));
  for (const b of [
    { code: 'HQ', name: 'Headquarters — Bengaluru' },
    { code: 'KOL', name: 'East Hub — Kolkata' },
  ]) {
    if (!branchByCode.has(b.code)) {
      const created = await api<{ id: string; code: string }>('POST', '/v1/org/branches', token, b);
      branchByCode.set(b.code, created);
    }
  }
  console.log(`Branches: ${branchByCode.size} ready`);

  // Cost centres
  const existingCentres = await api<{ rows: Array<{ id: string; code: string }> }>('GET', '/v1/accounting/cost-centres?limit=500', token);
  const centreByCode = new Map(existingCentres.rows.map((c) => [c.code, c]));
  for (const c of [
    { code: 'CC-ENG', name: 'Engineering', parentId: null },
    { code: 'CC-SLS', name: 'Sales & Marketing', parentId: null },
    { code: 'CC-OPS', name: 'Operations', parentId: null },
  ]) {
    if (!centreByCode.has(c.code)) {
      const created = await api<{ id: string; code: string }>('POST', '/v1/accounting/cost-centres', token, c);
      centreByCode.set(c.code, created);
    }
  }
  console.log(`Cost centres: ${centreByCode.size} ready`);

  // Bank accounts
  const existingBanks = await api<{ rows: Array<{ id: string; code: string; ledgerId: string }> }>('GET', '/v1/accounting/bank-accounts?limit=500', token);
  const bankByCode = new Map(existingBanks.rows.map((b) => [b.code, b]));
  if (!bankByCode.has('HDFC-01')) {
    const created = await api<{ id: string; code: string; ledgerId: string }>('POST', '/v1/accounting/bank-accounts', token, {
      code: 'HDFC-01',
      name: 'HDFC Corporate Current',
      accountType: 'current',
      bankName: 'HDFC Bank',
      accountLast4: '4821',
      overdraftLimitMinor: '0',
    });
    bankByCode.set(created.code, created);
    console.log('Bank account HDFC-01 created');
  }

  // Vouchers (Journal, Payment, Receipt)
  const voucherTypeList = await api<{ rows: Array<{ id: string; kind: string }> }>('GET', '/v1/accounting/voucher-types?limit=50', token);
  const vtByKind = new Map(voucherTypeList.rows.map((v) => [v.kind, v.id]));
  const settlementLedgerId = bankByCode.get('HDFC-01')?.ledgerId ?? cashOrBankLedger?.id;

  if (vtByKind.get('journal') && expenseLedger && settlementLedgerId) {
    await postIdempotent('/v1/accounting/vouchers', token, {
      voucherTypeId: vtByKind.get('journal'),
      voucherDate: today,
      currency,
      narration: 'Monthly cloud backup & DNS renewal',
      branchId: branchByCode.get('HQ')?.id,
      lines: [
        { ledgerId: expenseLedger.id, side: 'debit', minor: '150000', narration: 'Cloud backup' },
        { ledgerId: settlementLedgerId, side: 'credit', minor: '150000', narration: 'Bank settlement' },
      ],
      idempotencyKey: 'seed-demo-jv-1',
    }, 'Journal voucher 1');
  }

  const v1Payable = partyByCode.get('V001')?.payableLedgerId;
  if (vtByKind.get('payment') && v1Payable && settlementLedgerId) {
    await postIdempotent('/v1/accounting/vouchers', token, {
      voucherTypeId: vtByKind.get('payment'),
      voucherDate: today,
      currency,
      narration: 'Payment to CloudHost Infrastructure (CH-2026-104)',
      lines: [
        { ledgerId: v1Payable, side: 'debit', minor: '420000', narration: 'Vendor bill settlement' },
        { ledgerId: settlementLedgerId, side: 'credit', minor: '420000', narration: 'NEFT transfer' },
      ],
      idempotencyKey: 'seed-demo-pv-1',
    }, 'Payment voucher 1');
  }

  const c2Receivable = partyByCode.get('C002')?.receivableLedgerId;
  if (vtByKind.get('receipt') && c2Receivable && settlementLedgerId) {
    await postIdempotent('/v1/accounting/vouchers', token, {
      voucherTypeId: vtByKind.get('receipt'),
      voucherDate: today,
      currency,
      narration: 'Receipt from Horizon Tech Systems',
      lines: [
        { ledgerId: settlementLedgerId, side: 'debit', minor: '850000', narration: 'Incoming wire' },
        { ledgerId: c2Receivable, side: 'credit', minor: '850000', narration: 'Customer invoice settlement' },
      ],
      idempotencyKey: 'seed-demo-rv-1',
    }, 'Receipt voucher 1');
  }
}

async function seedInventory(token: string) {
  // Units of measure
  const existingUoms = await api<{ rows: Array<{ id: string; code: string }> }>('GET', '/v1/inventory/uoms?limit=500', token);
  const uomByCode = new Map(existingUoms.rows.map((u) => [u.code, u]));
  for (const u of [
    { code: 'PCS', name: 'Pieces', uqc: 'PCS', qtyScale: 0, isActive: true },
    { code: 'HR', name: 'Hours', uqc: 'HRS', qtyScale: 2, isActive: true },
    { code: 'BOX', name: 'Box', uqc: 'BOX', qtyScale: 0, isActive: true },
    { code: 'KG', name: 'Kilogram', uqc: 'KGS', qtyScale: 3, isActive: true },
  ]) {
    if (!uomByCode.has(u.code)) {
      const created = await api<{ id: string; code: string }>('POST', '/v1/inventory/uoms', token, u);
      uomByCode.set(created.code, created);
    }
  }
  console.log(`Inventory units: ${uomByCode.size} ready`);

  // Item groups (categories)
  const existingCats = await api<{ rows: Array<{ id: string; code: string }> }>('GET', '/v1/inventory/categories?limit=500', token);
  const catByCode = new Map(existingCats.rows.map((c) => [c.code, c]));
  for (const c of [
    { code: 'SRV', name: 'Services', description: 'SaaS subscriptions and consulting', isActive: true },
    { code: 'HW', name: 'Hardware', description: 'Workstations and networking gear', isActive: true },
    { code: 'SUP', name: 'Office Supplies', description: 'Consumables and stationery', isActive: true },
  ]) {
    if (!catByCode.has(c.code)) {
      const created = await api<{ id: string; code: string }>('POST', '/v1/inventory/categories', token, c);
      catByCode.set(created.code, created);
    }
  }
  if (!catByCode.has('LIC') && catByCode.get('SRV')) {
    const created = await api<{ id: string; code: string }>('POST', '/v1/inventory/categories', token, {
      code: 'LIC',
      name: 'Software Licenses',
      parentId: catByCode.get('SRV')!.id,
      description: 'Annual and seat-based software licenses',
      isActive: true,
    });
    catByCode.set(created.code, created);
  }
  console.log(`Inventory item groups: ${catByCode.size} ready`);

  // HSN/SAC codes & Tax codes
  const taxCodes = await api<{ rows: Array<{ id: string; code: string }> }>(
    'GET',
    '/v1/accounting/tax-codes?limit=100',
    token,
  ).catch(() => ({ rows: [] }));
  const gst18Id =
    taxCodes.rows.find((t) => t.code.includes('18'))?.id ?? taxCodes.rows[0]?.id;
  const gst5Id =
    taxCodes.rows.find((t) => t.code.includes('5'))?.id ?? gst18Id;

  const existingHsn = await api<{
    rows: Array<{ id: string; kind: string; code: string }>;
  }>('GET', '/v1/accounting/hsn-codes?limit=100', token).catch(() => ({
    rows: [],
  }));
  const hsnByCode = new Map(existingHsn.rows.map((h) => [h.code, h]));
  for (const h of [
    { kind: 'hsn', code: '8471', description: 'Computers and laptops', taxCodeId: gst18Id },
    { kind: 'hsn', code: '8517', description: 'Networking routers and modems', taxCodeId: gst18Id },
    { kind: 'hsn', code: '4802', description: 'Uncoated writing and printing paper', taxCodeId: gst18Id },
    { kind: 'hsn', code: '3006', description: 'First-aid boxes and kits', taxCodeId: gst5Id },
    { kind: 'sac', code: '998314', description: 'IT design and SaaS services', taxCodeId: gst18Id },
  ]) {
    if (!hsnByCode.has(h.code)) {
      const created = await api<{ id: string; kind: string; code: string }>(
        'POST',
        '/v1/accounting/hsn-codes',
        token,
        h,
      ).catch(() => null);
      if (created) hsnByCode.set(created.code, created);
    }
  }

  // Items
  const existingItems = await api<{ rows: Array<{ id: string; sku: string }> }>('GET', '/v1/inventory/items?limit=500', token);
  const itemBySku = new Map(existingItems.rows.map((i) => [i.sku, i]));
  const pcsId = uomByCode.get('PCS')?.id;
  const hrId = uomByCode.get('HR')?.id;
  const boxId = uomByCode.get('BOX')?.id;

  const desiredItems = [
    pcsId && {
      sku: 'SKU-SAAS-ENT',
      name: 'Enterprise SaaS Plan (Annual)',
      kind: 'service',
      categoryId: catByCode.get('LIC')?.id ?? catByCode.get('SRV')?.id,
      baseUomId: pcsId,
      isStocked: false,
      isActive: true,
      salePriceMinor: '12000000',
      hsnCodeId: hsnByCode.get('998314')?.id,
      taxCodeId: gst18Id,
      description: 'Annual enterprise workspace subscription',
    },
    hrId && {
      sku: 'SKU-SUP-RET',
      name: 'Support & Implementation Retainer',
      kind: 'service',
      categoryId: catByCode.get('SRV')?.id,
      baseUomId: hrId,
      isStocked: false,
      isActive: true,
      salePriceMinor: '500000',
      hsnCodeId: hsnByCode.get('998314')?.id,
      taxCodeId: gst18Id,
      description: 'Dedicated engineering & onboarding hours',
    },
    pcsId && {
      sku: 'SKU-HW-LAP',
      name: 'Developer Workstation Laptop',
      kind: 'goods',
      categoryId: catByCode.get('HW')?.id,
      baseUomId: pcsId,
      isStocked: true,
      isActive: true,
      purchasePriceMinor: '8500000',
      salePriceMinor: '11500000',
      reorderLevel: '3',
      reorderQty: '10',
      hsnCodeId: hsnByCode.get('8471')?.id,
      taxCodeId: gst18Id,
      description: '16-inch workstation laptop for engineering',
    },
    pcsId && {
      sku: 'SKU-HW-RTR',
      name: 'Enterprise Wi-Fi 6 Router',
      kind: 'goods',
      categoryId: catByCode.get('HW')?.id,
      baseUomId: pcsId,
      isStocked: true,
      isActive: true,
      purchasePriceMinor: '1200000',
      salePriceMinor: '1850000',
      reorderLevel: '5',
      reorderQty: '15',
      hsnCodeId: hsnByCode.get('8517')?.id,
      taxCodeId: gst18Id,
      description: 'Dual-band office access point',
    },
    boxId && {
      sku: 'SKU-SUP-PRN',
      name: 'A4 Paper Ream (Box of 5)',
      kind: 'goods',
      categoryId: catByCode.get('SUP')?.id,
      baseUomId: boxId,
      isStocked: true,
      isActive: true,
      purchasePriceMinor: '140000',
      salePriceMinor: '200000',
      reorderLevel: '10',
      reorderQty: '30',
      hsnCodeId: hsnByCode.get('4802')?.id,
      taxCodeId: gst18Id,
      description: '80gsm A4 printing paper box',
    },
    pcsId && {
      sku: 'SKU-MED-KIT',
      name: 'Office First-Aid Kit',
      kind: 'goods',
      categoryId: catByCode.get('SUP')?.id,
      baseUomId: pcsId,
      isStocked: true,
      isActive: true,
      tracking: 'batch',
      hasExpiry: true,
      purchasePriceMinor: '90000',
      salePriceMinor: '149900',
      reorderLevel: '5',
      reorderQty: '20',
      hsnCodeId: hsnByCode.get('3006')?.id,
      taxCodeId: gst5Id,
      description: 'Standard office emergency medical kit',
    },
  ].filter(Boolean) as Array<Record<string, unknown>>;

  let createdItems = 0;
  for (const item of desiredItems) {
    const sku = String(item.sku);
    const existing = itemBySku.get(sku);
    if (!existing) {
      const created = await api<{ id: string; sku: string }>(
        'POST',
        '/v1/inventory/items',
        token,
        item,
      );
      itemBySku.set(created.sku, created);
      createdItems++;
    } else {
      await api('PATCH', `/v1/inventory/items/${existing.id}`, token, {
        purchasePriceMinor: item.purchasePriceMinor,
        salePriceMinor: item.salePriceMinor,
        reorderLevel: item.reorderLevel,
        reorderQty: item.reorderQty,
        hsnCodeId: item.hsnCodeId,
        taxCodeId: item.taxCodeId,
      }).catch(() => undefined);
    }
  }
  console.log(`Inventory items: ${createdItems} created (${existingItems.rows.length} existing)`);

  // Branches & Warehouses
  const branchesRes = await api<{ rows: Array<{ id: string; code: string; name: string }> }>(
    'GET',
    '/v1/org/branches?limit=50',
    token,
  );
  const mainBranchId = branchesRes.rows[0]?.id;
  let secondBranchId = branchesRes.rows[1]?.id;
  if (!secondBranchId) {
    const b2 = await api<{ id: string }>('POST', '/v1/org/branches', token, {
      code: 'BR-BLR',
      name: 'Bengaluru Branch',
    });
    secondBranchId = b2.id;
  }

  const whRes = await api<{ rows: Array<{ id: string; code: string; isTransit?: boolean }> }>(
    'GET',
    '/v1/inventory/warehouses?limit=50',
    token,
  );
  const whByCode = new Map(whRes.rows.map((w) => [w.code.toUpperCase(), w]));
  if (!whByCode.has('MAIN') && mainBranchId) {
    const w1 = await api<{ id: string; code: string }>('POST', '/v1/inventory/warehouses', token, {
      code: 'MAIN',
      name: 'Main Warehouse',
      branchId: mainBranchId,
      warehouseType: 'main',
      isDefault: true,
    });
    whByCode.set('MAIN', w1);
  }
  if (!whByCode.has('BLR') && secondBranchId) {
    const w2 = await api<{ id: string; code: string }>('POST', '/v1/inventory/warehouses', token, {
      code: 'BLR',
      name: 'Bengaluru Store',
      branchId: secondBranchId,
      warehouseType: 'storage',
    });
    whByCode.set('BLR', w2);
  }
  const mainWhId = whByCode.get('MAIN')?.id ?? whRes.rows.find((w) => !w.isTransit)?.id;
  const blrWhId = whByCode.get('BLR')?.id;
  console.log(`Inventory warehouses: ${whByCode.size} ready`);

  // Opening Stock (includes a near-expiry batch lot for SKU-MED-KIT)
  const todayStr = new Date().toISOString().slice(0, 10);
  const nearExpiryStr = new Date(Date.now() + 15 * 86_400_000).toISOString().slice(0, 10);
  const rtrId = itemBySku.get('SKU-HW-RTR')?.id;
  const prnId = itemBySku.get('SKU-SUP-PRN')?.id;
  const medId = itemBySku.get('SKU-MED-KIT')?.id;
  const lapId = itemBySku.get('SKU-HW-LAP')?.id;

  if (mainWhId && rtrId && prnId && medId && lapId) {
    await postIdempotent(
      '/v1/inventory/documents/opening',
      token,
      {
        documentDate: todayStr,
        currency: 'INR',
        narration: 'Demo initial opening stock',
        idempotencyKey: 'demo-inv-opening-v1',
        lines: [
          { itemId: lapId, warehouseId: mainWhId, quantity: '8', unitCostMinor: '8500000' },
          { itemId: rtrId, warehouseId: mainWhId, quantity: '20', unitCostMinor: '1200000' },
          { itemId: prnId, warehouseId: mainWhId, quantity: '40', unitCostMinor: '140000' },
          {
            itemId: medId,
            warehouseId: mainWhId,
            quantity: '15',
            unitCostMinor: '90000',
            lot: {
              lotNo: 'BATCH-MED-001',
              mfgDate: todayStr,
              expiryDate: nearExpiryStr,
              salePriceMinor: '149900',
            },
          },
        ],
      },
      'Opening stock',
    );
  }

  // Stock Transfer (MAIN -> BLR)
  if (mainWhId && blrWhId && rtrId && prnId) {
    try {
      const tr = await api<{ id: string; number: string }>(
        'POST',
        '/v1/inventory/transfers',
        token,
        {
          fromWarehouseId: mainWhId,
          toWarehouseId: blrWhId,
          dispatchDate: todayStr,
          narration: 'Demo branch stock transfer',
          idempotencyKey: 'demo-inv-transfer-v1',
          lines: [
            { itemId: rtrId, quantity: '5' },
            { itemId: prnId, quantity: '10' },
          ],
        },
      );
      console.log(`Stock transfer dispatched: ${tr.number}`);
      await api('POST', `/v1/inventory/transfers/${tr.id}/receive`, token, {
        receiveDate: todayStr,
        idempotencyKey: 'demo-inv-transfer-rcv-v1',
        lines: [
          { itemId: rtrId, qtyReceived: '5' },
          { itemId: prnId, qtyReceived: '10' },
        ],
      }).catch(() => undefined);
    } catch (err) {
      if (err instanceof Error && err.message.includes('-> 409:')) {
        console.log('Stock transfer: already exists');
      } else {
        throw err;
      }
    }
  }

  // Retail Purchase + GRN
  if (mainWhId && rtrId && prnId) {
    await api('POST', '/v1/accounting/chart/seed-default', token).catch(() => undefined);
    await api('GET', '/v1/retail/settings', token).catch(() => undefined);
    const partiesRes = await api<{ rows: Array<{ id: string; kind: string }> }>(
      'GET',
      '/v1/accounting/parties?limit=50',
      token,
    ).catch(() => ({ rows: [] }));
    const vendorId = partiesRes.rows.find((p) => p.kind === 'vendor' || p.kind === 'both')?.id;
    if (vendorId) {
      const taxSettings = await api<{ jurisdictionCode?: string | null }>(
        'GET',
        '/v1/accounting/tax/settings',
        token,
      ).catch(() => ({ jurisdictionCode: null }));
      const jurisdictions = await api<Array<{ code: string }>>(
        'GET',
        '/v1/accounting/tax/jurisdictions',
        token,
      ).catch(() => []);
      const jCode =
        taxSettings.jurisdictionCode ||
        jurisdictions[0]?.code ||
        '29';
      await api('PUT', `/v1/accounting/parties/${vendorId}/tax-profile`, token, {
        jurisdictionCode: jCode,
      });
      try {
        const purchase = await api<{ id: string; number: string }>(
          'POST',
          '/v1/retail/purchases',
          token,
          {
            partyId: vendorId,
            supplierBillNo: 'SUP-INV-2026-001',
            purchaseDate: todayStr,
            idempotencyKey: 'demo-retail-purchase-v1',
            lines: [
              { itemId: rtrId, quantity: '10', unitCostMinor: '1200000' },
              { itemId: prnId, quantity: '25', unitCostMinor: '140000' },
            ],
          },
        );
        console.log(`Retail purchase: ${purchase.number}`);
        const purchaseDetail = await api<{
          lines: Array<{ id: string; quantity: string }>;
        }>('GET', `/v1/retail/purchases/${purchase.id}`, token);
        await postIdempotent(
          `/v1/retail/purchases/${purchase.id}/receive`,
          token,
          {
            warehouseId: mainWhId,
            receiptDate: todayStr,
            idempotencyKey: 'demo-retail-grn-v1',
            lines: purchaseDetail.lines.map((l) => ({
              purchaseLineId: l.id,
              quantity: l.quantity,
            })),
          },
          'Retail GRN',
        );
      } catch (err) {
        if (err instanceof Error && err.message.includes('-> 409:')) {
          console.log('Retail purchase: already exists');
        } else {
          throw err;
        }
      }
    }
  }
}

async function main() {
  console.log(`Authenticating ${ADMIN_EMAIL} on tenant "${TENANT_ID}" at ${API_URL}...`);
  const auth = await api<{ accessToken?: string }>('POST', '/v1/auth/login', undefined, {
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
  });
  if (!auth?.accessToken) throw new Error('Missing accessToken from login response');

  await seedCrm(auth.accessToken);
  await seedAccounting(auth.accessToken);
  await seedInventory(auth.accessToken);
  console.log('Demo CRM, Accounting & Inventory seed complete.');
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
