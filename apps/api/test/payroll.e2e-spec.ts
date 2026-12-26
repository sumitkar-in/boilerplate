import { ComplianceService } from '../src/modules/payroll/compliance.service';
import { EsiReturnService } from '../src/modules/payroll/esi-return.service';
import { EcrService } from '../src/modules/payroll/ecr.service';
import { PdfService } from '../src/core/pdf';
import { StorageService } from '../src/core/storage/storage.service';
import { WeeklyDocumentsService } from '../src/modules/payroll/weekly-documents.service';
import { PayrollCsvProcessor } from '../src/modules/payroll/jobs/payroll-csv.processor';
import { PaymentsService } from '../src/modules/payroll/payments.service';
import { RunsService } from '../src/modules/payroll/runs.service';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { sql } from 'drizzle-orm';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { drainEvents } from './utils/drain-events';
import { TdsReturnService } from '../src/modules/payroll/tds-return.service';
import { PayslipNoticeService } from '../src/modules/payroll/payslip-notice.service';
import { FeatureFlagsService } from '../src/core/feature-flags/feature-flags.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Payroll (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let n = 0;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
  const patch = (url: string, body: object) =>
    auth(api().patch(`/api/v1${url}`)).send(body);

  const ledger = async (code: string, nature: string, group: string) => {
    const groups = (
      await get(
        `/accounting/groups?search=${encodeURIComponent(group)}`,
      ).expect(200)
    ).body.rows as Array<{ id: string; name: string }>;
    return (
      await post('/accounting/ledgers', {
        name: code,
        code,
        nature,
        groupId: groups.find((g) => g.name === group)!.id,
      }).expect(201)
    ).body.id as string;
  };
  const balance = async (id: string) => {
    const rows = (await get('/accounting/reports/trial-balance').expect(200))
      .body.rows as Array<{
      ledgerId: string;
      closingDebitMinor: string;
      closingCreditMinor: string;
    }>;
    const r = rows.find((x) => x.ledgerId === id);
    return r ? BigInt(r.closingDebitMinor) - BigInt(r.closingCreditMinor) : 0n;
  };
  const employee = async () =>
    (
      await post('/employees', {
        name: `Person ${++n}`,
        phone: `+9198000001${10 + n}`,
        email: `payee${n}@example.com`,
      }).expect(201)
    ).body.id as string;

  let structureId: string;
  let comp: Record<string, string>;
  let netPay: string;
  let full: string;
  let part: string;
  let correction: string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: [
        'notifications',
        'payroll',
        'people',
        'employees',
        'departments',
        'accounting',
        'loans',
        'leave',
        'attendance',
      ],
    });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
    // Off until the test that needs it: with it on, payroll requires a locked month.
    await app
      .get(FeatureFlagsService)
      .setEnabled(tenant.tenantId, 'attendance', false);
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    await post('/payroll/rules/install').expect(201);

    const salaryExp = await ledger('SALEXP', 'expense', 'Operating Expenses');
    const pfExp = await ledger('PFEXP', 'expense', 'Operating Expenses');
    const pfPay = await ledger('PFPAY', 'liability', 'Current Liabilities');
    const ptPay = await ledger('PTPAY', 'liability', 'Current Liabilities');
    netPay = await ledger('NETPAY', 'liability', 'Current Liabilities');

    const mk = async (body: object) =>
      (await post('/payroll/components', body).expect(201)).body.id as string;
    comp = {
      BASIC: await mk({
        code: 'BASIC',
        name: 'Basic',
        kind: 'earning',
        calc: 'fixed',
        tags: ['basic'],
        taxable: true,
        countsInGross: true,
        expenseLedgerId: salaryExp,
      }),
      HRA: await mk({
        code: 'HRA',
        name: 'House rent',
        kind: 'earning',
        calc: 'formula',
        formula: 'BASIC * 0.4',
        taxable: true,
        countsInGross: true,
        expenseLedgerId: salaryExp,
      }),
      PF_EE: await mk({
        code: 'PF_EE',
        name: 'PF employee',
        kind: 'deduction',
        calc: 'statutory',
        statutory: 'pf_employee',
        payableLedgerId: pfPay,
      }),
      PF_ER: await mk({
        code: 'PF_ER',
        name: 'PF employer',
        kind: 'employer',
        calc: 'statutory',
        statutory: 'pf_employer',
        expenseLedgerId: pfExp,
        payableLedgerId: pfPay,
      }),
      PT: await mk({
        code: 'PT',
        name: 'Professional tax',
        kind: 'deduction',
        calc: 'statutory',
        statutory: 'pt',
        payableLedgerId: ptPay,
      }),
    };
    structureId = (
      await post('/payroll/structures', {
        code: 'STD',
        name: 'Standard',
        componentIds: Object.values(comp),
      }).expect(201)
    ).body.id;

    full = await employee();
    part = await employee();
    for (const [id, joined] of [
      [full, '2026-01-01'],
      [part, '2026-01-01'],
    ]) {
      await post('/people/profiles', {
        employeeId: id,
        joiningDate: joined,
      }).expect(201);
      await post(`/people/profiles/${id}/payroll-status`, {
        status: 'payroll',
        effectiveMonth: '2026-01',
      }).expect(201);
      await post(`/payroll/employees/${id}/assignments`, {
        structureId,
        effectiveFrom: '2026-01-01',
        currency: 'INR',
        values: [{ componentId: comp.BASIC, amountMinor: '5000000' }],
      }).expect(201);
    }
    // Leaves on 15 April: 15 of 30 days.
    await patch(`/people/profiles/${part}`, {
      leavingDate: '2026-04-15',
    }).expect(200);
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('takes a new dated rule, and refuses a malformed shift allowance', async () => {
    const add = (value: unknown) =>
      post('/payroll/rules', {
        key: 'shift_allowance',
        value,
        effectiveFrom: '2099-01-01',
      });
    await add({ perDayMinor: { night: 'lots' } }).expect(400);
    await add({ perDayMinor: {} }).expect(201);
    await add({ perDayMinor: {} }).expect(409);
  });

  it('prepares a month: formulas, statutory, West Bengal professional tax and proration', async () => {
    const run = (await post('/payroll/runs', { month: '2026-04' }).expect(201))
      .body;
    const slips = run.payslips as Array<{
      employeeId: string;
      grossMinor: string;
      netMinor: string;
      payableDays: number;
      warnings: Array<{ code: string }>;
      lines: Array<{ componentCode: string; amountMinor: string }>;
    }>;
    const a = slips.find((s) => s.employeeId === full)!;
    const line = (s: typeof a, c: string) =>
      s.lines.find((l) => l.componentCode === c)?.amountMinor;
    expect(a.grossMinor).toBe('7000000');
    expect(line(a, 'HRA')).toBe('2000000');
    expect(line(a, 'PF_EE')).toBe('180000');
    expect(line(a, 'PT')).toBe('20000');
    expect(a.netMinor).toBe('6800000');
    expect(a.warnings.map((w) => w.code)).toContain('PF_WAGE_CEILING');
    const b = slips.find((s) => s.employeeId === part)!;
    expect(b.payableDays).toBe(15);
    expect(line(b, 'BASIC')).toBe('2500000');
    expect(
      run.ruleSnapshot.rules.some((r: { key: string }) => r.key === 'pt.WB'),
    ).toBe(true);
    // Preparing again replaces the draft instead of adding a second run.
    const again = (
      await post('/payroll/runs', { month: '2026-04' }).expect(201)
    ).body;
    expect(again.id).toBe(run.id);
  });

  it('keeps approval apart from preparation, then posts one balanced journal', async () => {
    const [run] = (await get('/payroll/runs').expect(200)).body.rows as Array<{
      id: string;
      totalNetMinor: string;
    }>;
    await post(`/payroll/runs/${run.id}/approve`, {
      idempotencyKey: 'a1',
    }).expect(403); // the same person prepared it
    await put('/payroll/settings', { separateApprover: false }).expect(200);
    await post(`/payroll/runs/${run.id}/approve`, {
      idempotencyKey: 'a1',
    }).expect(409); // no net payable ledger yet
    await put('/payroll/settings', { netPayableLedgerId: netPay }).expect(200);
    await post(`/payroll/runs/${run.id}/approve`, {
      idempotencyKey: 'a1',
    }).expect((r) => {
      if (r.status !== 201) throw new Error(JSON.stringify(r.body));
    });
    expect(await balance(netPay)).toBe(-BigInt(run.totalNetMinor));
    const tb = (await get('/accounting/reports/trial-balance').expect(200))
      .body as {
      totalDebitMinor?: string;
      totalCreditMinor?: string;
    };
    if (tb.totalDebitMinor)
      expect(tb.totalDebitMinor).toBe(tb.totalCreditMinor);
    await post('/payroll/runs', { month: '2026-04' }).expect(409); // approved runs are immutable
    await post(`/payroll/runs/${run.id}/approve`, {
      idempotencyKey: 'a2',
    }).expect(409);
    await post(`/payroll/runs/${run.id}/lock`).expect(201);
    await post(`/payroll/runs/${run.id}/lock`).expect(409);
  });

  it('prints a payslip PDF and holds the payment file until bank details exist', async () => {
    const [run] = (await get('/payroll/runs').expect(200)).body.rows as Array<{
      id: string;
    }>;
    const pdf = await get(`/payroll/runs/${run.id}/payslips/${full}/pdf`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
    const detail = (await get(`/payroll/runs/${run.id}`).expect(200)).body;
    expect(detail.payslips[0].employeeName).toMatch(/^Person/);
    // No bank details yet: the file is refused and names the people.
    const refused = await post(`/payroll/runs/${run.id}/payment-file`).expect(
      409,
    );
    expect(JSON.stringify(refused.body)).toContain('EMP-');
    for (const id of [full, part]) {
      const digits = String(1000000 + n++);
      await put(`/people/profiles/${id}/identifiers`, {
        kind: 'bank_account',
        value: digits,
      }).expect(200);
      await put(`/people/profiles/${id}/identifiers`, {
        kind: 'bank_code',
        value: 'HDFC0001234',
      }).expect(200);
    }
    const queued = (
      await post(`/payroll/runs/${run.id}/payment-file`).expect(201)
    ).body;
    expect(queued.jobId).toBeTruthy();
  });

  it('corrects a locked month with a supplementary run that carries only the difference', async () => {
    // A late pay rise back-dated to April: BASIC 50,000 becomes 60,000.
    await post(`/payroll/employees/${full}/assignments`, {
      structureId,
      effectiveFrom: '2026-04-01',
      currency: 'INR',
      values: [{ componentId: comp.BASIC, amountMinor: '6000000' }],
    }).expect(201);
    await post('/payroll/runs', {
      month: '2026-04',
      supplementary: true,
      employeeIds: [full],
    })
      .expect(201)
      .expect((r) => {
        const slip = r.body.payslips[0];
        const line = (c: string) =>
          slip.lines.find(
            (l: { componentCode: string }) => l.componentCode === c,
          )?.amountMinor;
        expect(r.body.kind).toBe('supplementary');
        expect(r.body.payslips).toHaveLength(1);
        expect(line('BASIC')).toBe('1000000');
        expect(line('HRA')).toBe('400000');
        expect(line('PF_EE')).toBeUndefined(); // capped at the ceiling both times: no change
        expect(slip.grossMinor).toBe('1400000');
        expect(slip.netMinor).toBe('1400000');
        correction = r.body.id;
      });
    const sum = (await get(`/payroll/runs/${correction}/summary`).expect(200))
      .body;
    expect(sum.tieOut.balanced).toBe(true);
    expect(
      sum.components.find((c: { code: string }) => c.code === 'BASIC').amount,
    ).toBe('1000000');
    await post(`/payroll/runs/${correction}/approve`, {
      idempotencyKey: 'c1',
      voucherDate: '2026-05-05',
    }).expect(201);
    const regular = (
      await get('/payroll/runs?search=2026-04').expect(200)
    ).body.rows.find((r: { kind: string }) => r.kind === 'regular');
    expect(await balance(netPay)).toBe(
      -(BigInt(regular.totalNetMinor) + 1_400_000n),
    );
    // Nothing left to correct: refused, and no empty draft is left behind.
    await post('/payroll/runs', {
      month: '2026-04',
      supplementary: true,
      employeeIds: [full],
    }).expect(409);
  });

  it('recovers a loan given to an employee from salary and repays it through loans', async () => {
    const clearing = await ledger('LNREC', 'liability', 'Current Liabilities');
    const empLoan = await ledger('EMPLOAN', 'asset', 'Loans and Advances');
    const prod = (
      await post('/loans/products', {
        code: 'EMPADV',
        name: 'Employee advance',
        kind: 'loan_given',
        principalLedgerId: empLoan,
        interestLedgerId: await ledger(
          'EMPINT',
          'income',
          'Indirect and Other Income',
        ),
        accruedLedgerId: await ledger('EMPACC', 'asset', 'Current Assets'),
        settlementLedgerId: clearing,
      }).expect(201)
    ).body.id as string;
    const loan = (
      await post('/loans/accounts', {
        accountNo: 'ADV-1',
        productId: prod,
        partyRef: 'Employee',
        counterpartyType: 'employee',
        employeeId: full,
        principalMinor: '600000',
        currency: 'INR',
        rateBp: 0,
        termMonths: 6,
        startDate: '2026-04-01',
      }).expect(201)
    ).body.id as string;
    await post(`/loans/accounts/${loan}/disburse`, {
      date: '2026-04-01',
      idempotencyKey: 'adv-d',
    }).expect(201);
    // Without the recovery ledger the month cannot be prepared.
    await post('/payroll/runs', { month: '2026-05' }).expect(409);
    await put('/payroll/settings', { loanRecoveryLedgerId: clearing }).expect(
      200,
    );
    const may = (await post('/payroll/runs', { month: '2026-05' }).expect(201))
      .body;
    expect(may.loanRecoveries).toHaveLength(1);
    const withheld = BigInt(may.loanRecoveries[0].amountMinor);
    expect(withheld).toBeGreaterThan(0n);
    const slip = may.payslips.find(
      (p: { employeeId: string }) => p.employeeId === full,
    );
    expect(
      slip.lines.some(
        (l: { componentCode: string }) => l.componentCode === 'LOAN_RECOVERY',
      ),
    ).toBe(true);
    const approved = (
      await post(`/payroll/runs/${may.id}/approve`, {
        idempotencyKey: 'm1',
      }).expect(201)
    ).body;
    expect(approved.recoveries.applied).toBe(1);
    expect(approved.recoveries.failed).toHaveLength(0);
    const account = (await get(`/loans/accounts/${loan}`).expect(200)).body;
    expect(BigInt(account.outstandingMinor)).toBe(600_000n - withheld);
    // Locking is allowed once every withheld instalment is repaid.
    await post(`/payroll/runs/${may.id}/lock`).expect(201);
  });

  it('records a pay revision with the increase and refuses back-dating', async () => {
    await post(`/payroll/employees/${full}/assignments`, {
      structureId,
      effectiveFrom: '2026-01-01',
      currency: 'INR',
      values: [{ componentId: comp.BASIC, amountMinor: '6000000' }],
    }).expect(400);
    const rev = (
      await post(`/payroll/employees/${full}/assignments`, {
        structureId,
        effectiveFrom: '2026-07-01',
        currency: 'INR',
        values: [{ componentId: comp.BASIC, amountMinor: '7000000' }],
      }).expect(201)
    ).body;
    expect(rev.increaseMinor).toBe('1000000');
    expect(
      (await get(`/payroll/employees/${full}/assignments`).expect(200)).body,
    ).toHaveLength(3);
  });

  it('refuses a formula loop and an unknown function', async () => {
    await post('/payroll/components', {
      code: 'LOOPA',
      name: 'A',
      kind: 'earning',
      calc: 'formula',
      formula: 'LOOPB + 1',
    }).expect(201);
    await post('/payroll/components', {
      code: 'LOOPB',
      name: 'B',
      kind: 'earning',
      calc: 'formula',
      formula: 'LOOPA + 1',
    }).expect(400);
    await post('/payroll/components', {
      code: 'BAD',
      name: 'Bad',
      kind: 'earning',
      calc: 'formula',
      formula: 'process(1)',
    }).expect(400);
  });
  it('prepares a month without touching Loans when the feature is off', async () => {
    await app
      .get(FeatureFlagsService)
      .setEnabled(tenant.tenantId, 'loans', false);
    const june = (await post('/payroll/runs', { month: '2026-06' }).expect(201))
      .body;
    expect(june.loanRecoveries ?? []).toHaveLength(0);
    const slip = june.payslips.find(
      (p: { employeeId: string }) => p.employeeId === full,
    );
    expect(
      slip.lines.some(
        (l: { componentCode: string }) => l.componentCode === 'LOAN_RECOVERY',
      ),
    ).toBe(false);
    // Two people approving the same draft at once post one journal, not two.
    const before = await balance(netPay);
    const res = await Promise.all(
      ['x1', 'x2'].map((k) =>
        post(`/payroll/runs/${june.id}/approve`, { idempotencyKey: k }),
      ),
    );
    expect(res.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(before - (await balance(netPay))).toBe(BigInt(june.totalNetMinor));
  });

  it('takes approved unpaid leave off the pay, half days included', async () => {
    const type = (
      await post('/leave/types', {
        name: 'Loss of pay',
        isPaid: false,
        allowNegative: true,
      }).expect(201)
    ).body.id;
    // 30 and 31 August, then 1 September 2026: only the August working day counts in August.
    await app
      .get(TenantDbService, { strict: false })
      .withTenantDb(tenant, (db) =>
        db.execute(
          sql`insert into hr_leave_requests (employee_id, leave_type_id, from_date, to_date, units, leave_year, status)
            values (${full}, ${type}, '2026-08-31', '2026-09-01', 2000, 2026, 'approved')`,
        ),
      );
    const august = (
      await post('/payroll/runs', { month: '2026-08' }).expect(201)
    ).body;
    const slip = (run: { payslips: Array<Record<string, unknown>> }) =>
      run.payslips.find((p) => p.employeeId === full)!;
    expect(slip(august).unpaidDays).toBe(1);
    expect(slip(august).payableDays).toBe(30);
    // Days entered on the run replace what Leave says.
    const overridden = (
      await post('/payroll/runs', {
        month: '2026-08',
        unpaid: [{ employeeId: full, days: 0.5 }],
      }).expect(201)
    ).body;
    expect(slip(overridden).payableDays).toBe(30.5);
  });

  it('with attendance on, pays only from the locked month', async () => {
    await app
      .get(FeatureFlagsService)
      .setEnabled(tenant.tenantId, 'attendance', true);
    await post('/payroll/runs', { month: '2026-09' }).expect(409);
    await app
      .get(TenantDbService, { strict: false })
      .withTenantDb(tenant, async (db) => {
        await db.execute(
          sql`insert into hr_attendance_periods (month, locked_by) values ('2026-09', gen_random_uuid())`,
        );
        await db.execute(
          sql`insert into hr_attendance_summaries values ('2026-09', ${full}, 2500, 0, 20)`,
        );
        await db.execute(
          sql`update hr_attendance_summaries set ot_working_minutes = 60 where month = '2026-09'`,
        );
      });
    const run = (await post('/payroll/runs', { month: '2026-09' }).expect(201))
      .body;
    const slip = run.payslips.find(
      (p: { employeeId: string }) => p.employeeId === full,
    );
    expect(slip.unpaidDays).toBe(2.5);
    expect(slip.payableDays).toBe(27.5);
    expect(
      slip.lines.some(
        (l: { componentCode: string }) => l.componentCode === 'OVERTIME',
      ),
    ).toBe(true);
    // Locked again after the draft was worked out: the draft is out of date.
    await app
      .get(TenantDbService, { strict: false })
      .withTenantDb(tenant, (db) =>
        db.execute(
          sql`update hr_attendance_periods set locked_at = now() + interval '1 hour' where month = '2026-09'`,
        ),
      );
    const stale = await post(`/payroll/runs/${run.id}/approve`, {
      idempotencyKey: 'stale',
    }).expect(409);
    expect(stale.body.message).toMatch(/prepare the run again/);
  });

  it('pays a leave encashment once', async () => {
    await app
      .get(FeatureFlagsService)
      .setEnabled(tenant.tenantId, 'attendance', false);
    await post('/payroll/rules/install', {}).expect(201);
    const type = (
      await post('/leave/types', {
        name: 'Earned',
        allowNegative: true,
      }).expect(201)
    ).body.id;
    await app
      .get(TenantDbService, { strict: false })
      .withTenantDb(tenant, (db) =>
        db.execute(
          sql`insert into hr_leave_entries (employee_id, leave_type_id, leave_year, units, kind, created_at)
            values (${full}, ${type}, 2026, -3000, 'encashment', '2026-10-10')`,
        ),
      );
    const paid = (run: {
      payslips: {
        employeeId: string;
        lines: { componentCode: string }[];
      }[];
    }) =>
      run.payslips
        .find((p) => p.employeeId === full)
        ?.lines.some((l) => l.componentCode === 'ENCASHMENT') ?? false;
    const first = (
      await post('/payroll/runs', { month: '2026-10' }).expect(201)
    ).body;
    expect(paid(first)).toBe(true);
    // Redoing the draft pays it in the redone draft, not twice.
    const again = (
      await post('/payroll/runs', { month: '2026-10' }).expect(201)
    ).body;
    expect(paid(again)).toBe(true);
    const next = (await post('/payroll/runs', { month: '2026-11' }).expect(201))
      .body;
    expect(paid(next)).toBe(false);
  });

  it('pays an incentive once, taxed as one-off pay', async () => {
    const ledger = (await get('/payroll/settings').expect(200)).body
      .netPayableLedgerId as string;
    await post('/payroll/adjustments', {
      employeeId: full,
      kind: 'incentive',
      amountMinor: '100000',
      currency: 'INR',
      reason: 'Quarter target',
      month: '2026-12',
      expenseLedgerId: ledger,
      payableLedgerId: ledger,
    }).expect(201);
    const run = (await post('/payroll/runs', { month: '2026-12' }).expect(201))
      .body;
    const slip = run.payslips.find(
      (p: { employeeId: string }) => p.employeeId === full,
    );
    expect(
      slip.lines.find(
        (l: { componentCode: string }) => l.componentCode === 'INCENTIVE',
      ),
    ).toMatchObject({ amountMinor: '100000' });
  });

  it('corrects a month that had one-off pay without paying or taxing it again', async () => {
    const [december] = (
      await get('/payroll/runs').expect(200)
    ).body.rows.filter(
      (r: { month: string }) => r.month === '2026-12',
    ) as Array<{ id: string }>;
    await post(`/payroll/runs/${december.id}/approve`, {
      idempotencyKey: 'dec',
    }).expect(201);
    const correct = () =>
      post('/payroll/runs', {
        month: '2026-12',
        supplementary: true,
        employeeIds: [full],
      });
    const nothing = await correct().expect(409);
    expect(nothing.body.message).toMatch(/Nothing to correct/);
    await post('/payroll/adjustments', {
      employeeId: full,
      kind: 'arrear',
      amountMinor: '50000',
      currency: 'INR',
      reason: 'Missed allowance',
      month: '2026-12',
      expenseLedgerId: netPay,
      payableLedgerId: netPay,
    }).expect(201);
    const run = (await correct().expect(201)).body;
    expect(
      run.payslips[0].lines.map(
        (l: { componentCode: string }) => l.componentCode,
      ),
    ).toEqual(['ARREAR']);
    expect(run.payslips[0].netMinor).toBe('50000');
  });

  it('pays overtime from punches, approval and a locked month', async () => {
    await app
      .get(FeatureFlagsService)
      .setEnabled(tenant.tenantId, 'attendance', true);
    const shift = (
      await post('/attendance/shifts', {
        name: 'Office',
        segments: [{ start: 540, end: 1080 }],
        fullDayMinutes: 480,
        halfDayMinutes: 240,
        overtimeAfterMinutes: 30,
      }).expect(201)
    ).body.id;
    await post('/attendance/shift-assignments', {
      shiftId: shift,
      targetType: 'default',
      fromDate: '2026-01-01',
    }).expect(201);
    await patch('/attendance/settings', { trackingFrom: '2026-07-01' }).expect(
      200,
    );
    for (const punchedAt of ['2026-07-06T09:00:00Z', '2026-07-06T22:00:00Z'])
      await post('/attendance/punches', { employeeId: full, punchedAt }).expect(
        201,
      );
    // The employee asks through their own login; someone else decides.
    const login = {
      email: `ot-${tenant.slug}@e2e.test`,
      password: 'MemberPass123!',
    };
    await post('/auth/users', { ...login, role: 'member' }).expect(201);
    const own = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send(login)
        .expect(201)
    ).body.accessToken as string;
    const userId = (
      JSON.parse(Buffer.from(own.split('.')[1], 'base64url').toString()) as {
        sub: string;
      }
    ).sub;
    await put(`/people/profiles/${full}/user-link`, { userId }).expect(200);
    const asked = (
      await api()
        .post('/api/v1/attendance/me/requests')
        .set('Authorization', `Bearer ${own}`)
        .send({
          kind: 'overtime',
          fromDate: '2026-07-06',
          minutes: 120,
          reason: 'release',
        })
        .expect(201)
    ).body.id as string;
    const waiting = (await get('/approvals/inbox').expect(200)).body
      .rows as Array<{ id: string; subjectId: string }>;
    await post(
      `/approvals/requests/${waiting.find((r) => r.subjectId === asked)!.id}/approve`,
    ).expect(200);
    await drainEvents(app, tenant);
    await post('/attendance/periods', {
      month: '2026-07',
      acceptMissingPunches: true,
      acceptUnpaidOvertime: true,
    }).expect(201);
    const run = (await post('/payroll/runs', { month: '2026-07' }).expect(201))
      .body;
    const slip = run.payslips.find(
      (p: { employeeId: string }) => p.employeeId === full,
    );
    // Basic is 70,000.00 after the pay revision above: over 26 x 8 hours, twice over, for the two approved hours.
    expect(
      slip.lines.find(
        (l: { componentCode: string }) => l.componentCode === 'OVERTIME',
      )?.amountMinor,
    ).toBe('134615');
  });

  it('puts each payslip into one bank file only, holds included', async () => {
    await app
      .get(FeatureFlagsService)
      .setEnabled(tenant.tenantId, 'attendance', false);
    const newcomer = await employee();
    await post('/people/profiles', {
      employeeId: newcomer,
      joiningDate: '2026-01-01',
    }).expect(201);
    await post(`/people/profiles/${newcomer}/payroll-status`, {
      status: 'payroll',
      effectiveMonth: '2027-01',
    }).expect(201);
    await post(`/payroll/employees/${newcomer}/assignments`, {
      structureId,
      effectiveFrom: '2027-01-01',
      currency: 'INR',
      values: [{ componentId: comp.BASIC, amountMinor: '1000000' }],
    }).expect(201);
    const run = (await post('/payroll/runs', { month: '2027-01' }).expect(201))
      .body;
    await post(`/payroll/runs/${run.id}/approve`, {
      idempotencyKey: 'jan',
    }).expect(201);
    const people = (run.payslips as Array<{ employeeId: string }>).map(
      (p) => p.employeeId,
    );
    const addBank = async (id: string) => {
      await put(`/people/profiles/${id}/identifiers`, {
        kind: 'bank_account',
        value: String(2000000 + n++),
      }).expect(200);
      await put(`/people/profiles/${id}/identifiers`, {
        kind: 'bank_code',
        value: 'HDFC0001234',
      }).expect(200);
    };
    const file = `/payroll/runs/${run.id}/payment-file`;
    const month = (
      await post('/payroll/runs', {
        month: '2027-02',
      }).expect(201)
    ).body;
    // A draft cannot be paid.
    await post(`/payroll/runs/${month.id}/payment-file`).expect(409);

    const held = newcomer;
    const others = people.filter((id) => id !== newcomer);
    for (const id of others) if (id !== full && id !== part) await addBank(id);
    await post(`/payroll/runs/${run.id}/payslips/${held}/release`, {
      reason: 'x',
    }).expect(409);
    await post(`/payroll/runs/${run.id}/payslips/${held}/hold`, {
      reason: 'Documents missing',
    }).expect(201);
    await post(file).expect(201);
    await post(file).expect(409);
    await post(`/payroll/runs/${run.id}/payslips/${others[0]}/hold`, {
      reason: 'Too late',
    }).expect(409);
    await post(`/payroll/runs/${run.id}/payslips/${held}/release`, {
      reason: 'Received',
    }).expect(200);
    await post(file).expect(409); // no bank details yet: nothing is claimed
    await addBank(held);
    await post(file).expect(201);
    const batches = (await get(`/payroll/runs/${run.id}`).expect(200)).body
      .paymentBatches as Array<{ id: string; employeeIds: string[] }>;
    expect(batches.map((b) => b.employeeIds.length)).toEqual([
      others.length,
      1,
    ]);
    expect(batches[1].employeeIds).toEqual([held]);
    await post(
      `/payroll/runs/${run.id}/payment-batches/${batches[1].id}/file`,
    ).expect(201);
    await post(
      `/payroll/runs/${month.id}/payment-batches/${batches[1].id}/file`,
    ).expect(404);
  });

  it('expenses a bonus once: paying it clears what accrued', async () => {
    const expense = await ledger('BONEXP', 'expense', 'Operating Expenses');
    const owed = await ledger('BONPAY', 'liability', 'Current Liabilities');
    const accrual = (
      await post('/payroll/components', {
        code: 'BONUS_ACC',
        name: 'Bonus accrual',
        kind: 'employer',
        calc: 'statutory',
        statutory: 'bonus',
        expenseLedgerId: expense,
        payableLedgerId: owed,
      }).expect(201)
    ).body.id as string;
    const withBonus = (
      await post('/payroll/structures', {
        code: 'BON',
        name: 'With bonus',
        componentIds: [comp.BASIC, accrual],
      }).expect(201)
    ).body.id as string;
    const person = await employee();
    await post('/people/profiles', {
      employeeId: person,
      joiningDate: '2026-02-01',
    }).expect(201);
    await post(`/people/profiles/${person}/payroll-status`, {
      status: 'payroll',
      effectiveMonth: '2026-02',
    }).expect(201);
    await post(`/payroll/employees/${person}/assignments`, {
      structureId: withBonus,
      effectiveFrom: '2026-02-01',
      currency: 'INR',
      values: [{ componentId: comp.BASIC, amountMinor: '1000000' }],
    }).expect(201);
    const pay = async (month: string) => {
      const run = (await post('/payroll/runs', { month }).expect(201)).body;
      await post(`/payroll/runs/${run.id}/approve`, {
        idempotencyKey: `bonus-${month}`,
      }).expect((r) => {
        if (r.status !== 201) throw new Error(JSON.stringify(r.body));
      });
    };
    await pay('2026-02');
    const month = -(await balance(owed));
    expect(month).toBeGreaterThan(0n);
    await post('/payroll/adjustments', {
      employeeId: person,
      kind: 'bonus',
      amountMinor: String(month),
      currency: 'INR',
      reason: 'Paid out',
      month: '2026-03',
      expenseLedgerId: expense,
      payableLedgerId: netPay,
    }).expect(201);
    await pay('2026-03');
    expect(await balance(expense)).toBe(month * 2n); // February and March accrual only
    expect(-(await balance(owed))).toBe(month); // February paid, March still owed
  });

  it('suggests a structure by grade, else department, without touching anyone pay', async () => {
    const department = (
      await post('/departments', { name: 'Stores' }).expect(201)
    ).body.id as string;
    const grade = (
      await post('/people/grades', { name: 'Grade 1', level: 1 }).expect(201)
    ).body.id as string;
    const person = (
      await post('/employees', {
        name: 'Graded',
        email: `graded-${tenant.slug}@e2e.test`,
        phone: '+15550007001',
        departmentId: department,
      }).expect(201)
    ).body.id as string;
    await post('/people/profiles', {
      employeeId: person,
      joiningDate: '2026-05-01',
      gradeId: grade,
    }).expect(201);
    const suggest = async (on: string) =>
      (
        await get(
          `/payroll/employees/${person}/suggested-structure?on=${on}`,
        ).expect(200)
      ).body;
    expect((await suggest('2026-06-01')).structureId).toBeNull();
    const set = (scope: string, scopeId: string, effectiveFrom: string) =>
      post('/payroll/structure-defaults', {
        scope,
        scopeId,
        structureId,
        effectiveFrom,
      }).expect(201);
    await set('department', department, '2026-05-01');
    await set('grade', grade, '2026-07-01');
    expect((await suggest('2026-06-01')).from).toBe('department');
    expect((await suggest('2026-07-01')).from).toBe('grade');
    const pay = await get(`/payroll/employees/${person}/assignments`).expect(
      200,
    );
    expect(pay.body).toEqual([]);
  });

  it('prepares corrections for a back-dated revision, oldest month first', async () => {
    const [person] = (
      (await get('/payroll/runs').expect(200)).body.rows as Array<{
        id: string;
        month: string;
      }>
    ).filter((r) => r.month === '2026-02');
    const [slip] = (
      (await get(`/payroll/runs/${person.id}`).expect(200)).body
        .payslips as Array<{
        employeeId: string;
        lines: Array<{ componentCode: string }>;
      }>
    ).filter((p) => p.lines.some((l) => l.componentCode === 'BONUS_ACC'));
    const body = { from: '2026-02-01', employeeIds: [slip.employeeId] };
    await post('/payroll/recalculate', {
      ...body,
      from: '2028-01-01',
    }).expect(409); // no approved month is that late
    const [pay] = (
      await get(`/payroll/employees/${slip.employeeId}/assignments`).expect(200)
    ).body as Array<{ structureId: string }>;
    await post(`/payroll/employees/${slip.employeeId}/assignments`, {
      structureId: pay.structureId,
      effectiveFrom: '2026-02-02',
      currency: 'INR',
      values: [{ componentId: comp.BASIC, amountMinor: '1200000' }],
    }).expect(201);
    const next = (await post('/payroll/recalculate', body).expect(201)).body;
    expect(next.month).toBe('2026-02');
    expect(next.laterMonths).toContain('2026-03');
    await post(`/payroll/runs/${next.runId}/approve`, {
      idempotencyKey: 'back-02',
    }).expect(201);
    const after = (
      await post('/payroll/recalculate', {
        ...body,
        from: '2026-03-01',
      }).expect(201)
    ).body;
    expect(after.month).toBe('2026-03');
  });

  it('projects no further salary for someone leaving that month', async () => {
    const tax = (
      await post('/payroll/components', {
        code: 'TDS',
        name: 'Income tax',
        kind: 'deduction',
        calc: 'statutory',
        statutory: 'tds',
        payableLedgerId: netPay,
      }).expect(201)
    ).body.id as string;
    const taxed = (
      await post('/payroll/structures', {
        code: 'TAXED',
        name: 'Taxed',
        componentIds: [comp.BASIC, tax],
      }).expect(201)
    ).body.id as string;
    const join = async (leavingDate?: string) => {
      const id = await employee();
      await post('/people/profiles', {
        employeeId: id,
        joiningDate: '2025-04-01',
      }).expect(201);
      await post(`/people/profiles/${id}/payroll-status`, {
        status: 'payroll',
        effectiveMonth: '2026-01',
      }).expect(201);
      await post(`/payroll/employees/${id}/assignments`, {
        structureId: taxed,
        effectiveFrom: '2025-04-01',
        currency: 'INR',
        values: [{ componentId: comp.BASIC, amountMinor: '300000000' }],
      }).expect(201);
      if (leavingDate)
        await patch(`/people/profiles/${id}`, { leavingDate }).expect(200);
      return id;
    };
    const stays = await join();
    const leaves = await join('2026-01-31');
    const run = (await post('/payroll/runs', { month: '2026-01' }).expect(201))
      .body;
    const tds = (id: string) =>
      BigInt(
        (run.payslips as Array<{ employeeId: string; tdsMinor: string }>).find(
          (p) => p.employeeId === id,
        )!.tdsMinor,
      );
    // With nothing paid earlier in the year, only this month is left to tax for the leaver.
    expect(tds(leaves)).toBeGreaterThan(0n);
    expect(tds(stays)).toBeGreaterThan(tds(leaves));
  });

  it('breaks a run down and queues its salary register', async () => {
    const [run] = (await get('/payroll/runs').expect(200)).body.rows as Array<{
      id: string;
      totalNetMinor: string;
    }>;
    const summary = (await get(`/payroll/runs/${run.id}/summary`).expect(200))
      .body as { byDepartment: Array<{ netMinor: string }> };
    expect(
      summary.byDepartment
        .reduce((t, r) => t + BigInt(r.netMinor), 0n)
        .toString(),
    ).toBe(run.totalNetMinor);
    await post(`/payroll/runs/${run.id}/register`).expect(201);
    // The worker's side, run by hand.
    const worker = new PayrollCsvProcessor(
      app.get(PaymentsService, { strict: false }),
      app.get(StorageService, { strict: false }),
      app.get(RunsService, { strict: false }),
      app.get(PdfService, { strict: false }),
      app.get(EcrService, { strict: false }),
      app.get(EsiReturnService, { strict: false }),
      app.get(PayslipNoticeService, { strict: false }),
      app.get(TdsReturnService, { strict: false }),
      app.get(WeeklyDocumentsService, { strict: false }),
    );
    for (const name of ['salary-register', 'payslips']) {
      const made = await worker.process({
        id: name,
        name,
        data: {
          tenant: { ...tenant, tenantSlug: 'payroll' },
          runId: run.id,
          locale: 'en-IN',
          part: 1,
          size: 50,
        },
      } as never);
      expect(made.rowCount).toBeGreaterThan(0);
      const { buffer } = await app
        .get(StorageService, { strict: false })
        .getFileBuffer(made.key);
      expect(buffer.length).toBeGreaterThan(100);
    }
  });

  it('settles a leaver once, before the month run', async () => {
    const leaver = await employee();
    await post('/people/profiles', {
      employeeId: leaver,
      joiningDate: '2025-04-01',
    }).expect(201);
    await post(`/people/profiles/${leaver}/payroll-status`, {
      status: 'payroll',
      effectiveMonth: '2025-11',
    }).expect(201);
    await post(`/payroll/employees/${leaver}/assignments`, {
      structureId,
      effectiveFrom: '2025-04-01',
      currency: 'INR',
      values: [{ componentId: comp.BASIC, amountMinor: '3000000' }],
    }).expect(201);
    // A colleague who stays, so the month has a run of its own.
    const stayer = await employee();
    await post('/people/profiles', {
      employeeId: stayer,
      joiningDate: '2025-04-01',
    }).expect(201);
    await post(`/people/profiles/${stayer}/payroll-status`, {
      status: 'payroll',
      effectiveMonth: '2025-11',
    }).expect(201);
    await post(`/payroll/employees/${stayer}/assignments`, {
      structureId,
      effectiveFrom: '2025-04-01',
      currency: 'INR',
      values: [{ componentId: comp.BASIC, amountMinor: '1000000' }],
    }).expect(201);
    const settle = () => post('/payroll/settlements', { employeeId: leaver });
    await settle().expect(400); // still employed
    await post('/payroll/adjustments', {
      employeeId: leaver,
      kind: 'recovery',
      amountMinor: '100000',
      currency: 'INR',
      reason: 'Notice shortfall',
      month: '2026-03',
      expenseLedgerId: netPay,
      payableLedgerId: netPay,
    }).expect(201);
    await patch(`/people/profiles/${leaver}`, {
      leavingDate: '2025-11-15',
    }).expect(200);
    const month = (
      await post('/payroll/runs', { month: '2025-11' }).expect(201)
    ).body;
    const run = (await settle().expect(201)).body;
    expect(run.kind).toBe('settlement');
    expect(run.month).toBe('2025-11');
    expect(run.payslips).toHaveLength(1);
    // Half of November, and the recovery entered for a later month.
    const line = (code: string) =>
      run.payslips[0].lines.find(
        (l: { componentCode: string }) => l.componentCode === code,
      )?.amountMinor;
    expect(line('BASIC')).toBe('1500000');
    expect(line('RECOVERY')).toBe('100000');
    expect((await settle().expect(201)).body.id).toBe(run.id); // a draft is replaced
    await post(`/payroll/runs/${run.id}/approve`, {
      idempotencyKey: 'exit',
    }).expect(201);
    await settle().expect(409);
    // The month run was drafted with them in it, so it has to be prepared again.
    // The settlement took them out of the month's draft, which can still be prepared again.
    const again = (
      await post('/payroll/runs', { month: '2025-11' }).expect(201)
    ).body;
    expect(again.id).toBe(month.id);
    expect(
      again.payslips.map((p: { employeeId: string }) => p.employeeId),
    ).not.toContain(leaver);
    expect(again.skipped).toContainEqual({
      employeeId: leaver,
      reason: 'SETTLED',
    });
    await post(`/payroll/runs/${again.id}/approve`, {
      idempotencyKey: 'nov-2',
    }).expect((r) => {
      if (r.status !== 201) throw new Error(JSON.stringify(r.body));
    });
    const none = await post('/payroll/runs', {
      month: '2025-11',
      supplementary: true,
      employeeIds: [leaver],
    }).expect(409);
    expect(none.body.message).toMatch(/Nothing to correct/);
  });

  it('takes a loan back from a settlement as far as the pay goes', async () => {
    await app
      .get(FeatureFlagsService)
      .setEnabled(tenant.tenantId, 'loans', true);
    const leaver = await employee();
    await post('/people/profiles', {
      employeeId: leaver,
      joiningDate: '2025-04-01',
    }).expect(201);
    await post(`/people/profiles/${leaver}/payroll-status`, {
      status: 'payroll',
      effectiveMonth: '2025-10',
    }).expect(201);
    await post(`/payroll/employees/${leaver}/assignments`, {
      structureId,
      effectiveFrom: '2025-04-01',
      currency: 'INR',
      values: [{ componentId: comp.BASIC, amountMinor: '1000000' }],
    }).expect(201);
    const [product] = (await get('/loans/products?search=EMPADV').expect(200))
      .body.rows as Array<{ id: string }>;
    const loan = (
      await post('/loans/accounts', {
        accountNo: 'ADV-EXIT',
        productId: product.id,
        partyRef: 'Leaver',
        counterpartyType: 'employee',
        employeeId: leaver,
        principalMinor: '6000000',
        currency: 'INR',
        rateBp: 0,
        termMonths: 12,
        startDate: '2025-09-01',
      }).expect(201)
    ).body.id as string;
    await post(`/loans/accounts/${loan}/disburse`, {
      date: '2025-09-01',
      idempotencyKey: 'exit-d',
    }).expect(201);
    await patch(`/people/profiles/${leaver}`, {
      leavingDate: '2025-10-31',
    }).expect(200);
    const run = (
      await post('/payroll/settlements', { employeeId: leaver }).expect(201)
    ).body;
    const [slip] = run.payslips;
    expect(slip.netMinor).toBe('0'); // everything went to the loan
    expect(slip.warnings.map((w: { code: string }) => w.code)).toContain(
      'LOAN_SHORTFALL',
    );
    const taken = BigInt(run.loanRecoveries[0].amountMinor);
    const done = (
      await post(`/payroll/runs/${run.id}/approve`, {
        idempotencyKey: 'exit-loan',
      }).expect(201)
    ).body;
    expect(done.recoveries).toEqual({ applied: 1, failed: [] });
    const account = (await get(`/loans/accounts/${loan}`).expect(200)).body;
    expect(BigInt(account.outstandingMinor)).toBe(6_000_000n - taken);
  });

  it('pays gratuity on exit out of what was accrued, or reverses it', async () => {
    const expense = await ledger('GRATEXP', 'expense', 'Operating Expenses');
    const owed = await ledger('GRATPAY', 'liability', 'Current Liabilities');
    const accrual = (
      await post('/payroll/components', {
        code: 'GRAT_ACC',
        name: 'Gratuity accrual',
        kind: 'employer',
        calc: 'statutory',
        statutory: 'gratuity',
        expenseLedgerId: expense,
        payableLedgerId: owed,
      }).expect(201)
    ).body.id as string;
    const withGratuity = (
      await post('/payroll/structures', {
        code: 'GRAT',
        name: 'With gratuity',
        componentIds: [comp.BASIC, accrual],
      }).expect(201)
    ).body.id as string;
    const settle = async (joiningDate: string, exitReason?: string) => {
      const id = await employee();
      await post('/people/profiles', { employeeId: id, joiningDate }).expect(
        201,
      );
      await post(`/people/profiles/${id}/payroll-status`, {
        status: 'payroll',
        effectiveMonth: '2025-09',
      }).expect(201);
      await post(`/payroll/employees/${id}/assignments`, {
        structureId: withGratuity,
        effectiveFrom: '2025-04-01',
        currency: 'INR',
        values: [{ componentId: comp.BASIC, amountMinor: '2600000' }],
      }).expect(201);
      await patch(`/people/profiles/${id}`, {
        leavingDate: '2025-09-30',
      }).expect(200);
      const run = (
        await post('/payroll/settlements', {
          employeeId: id,
          exitReason,
        }).expect(201)
      ).body;
      await post(`/payroll/runs/${run.id}/approve`, {
        idempotencyKey: `grat-${id}`,
      }).expect((r) => {
        if (r.status !== 201) throw new Error(JSON.stringify(r.body));
      });
      return run.payslips[0] as {
        lines: Array<{ componentCode: string; amountMinor: string }>;
      };
    };
    const before = await balance(expense);
    const long = await settle('2019-04-01'); // six and a half years
    const paid = long.lines
      .filter((l) => l.componentCode === 'GRATUITY')
      .reduce((t, l) => t + BigInt(l.amountMinor), 0n);
    expect(paid).toBe(9_000_000n); // 26,000 x 15/26 x 6
    expect(await balance(owed)).toBe(0n);
    expect((await balance(expense)) - before).toBe(9_000_000n);
    // The exit moves later and adds a year: only the difference is paid.
    const who = (
      (await get('/payroll/runs?limit=100').expect(200)).body.rows as Array<{
        kind: string;
        employeeId: string;
      }>
    ).find((r) => r.kind === 'settlement' && r.employeeId)!;
    const [first] = (
      (await get('/payroll/runs?limit=100').expect(200)).body.rows as Array<{
        kind: string;
        employeeId: string;
        month: string;
      }>
    ).filter((r) => r.kind === 'settlement' && r.month === '2025-09');
    expect(who).toBeDefined();
    await patch(`/people/profiles/${first.employeeId}`, {
      leavingDate: '2025-10-15',
    }).expect(200);
    const second = (
      await post('/payroll/settlements', {
        employeeId: first.employeeId,
      }).expect((r) => {
        if (r.status !== 201) throw new Error(JSON.stringify(r.body));
      })
    ).body;
    expect(
      (
        second.payslips[0].lines as Array<{
          componentCode: string;
          amountMinor: string;
        }>
      )
        .filter((l) => l.componentCode === 'GRATUITY')
        .reduce((t, l) => t + BigInt(l.amountMinor), 0n),
    ).toBe(1_500_000n);
    const short = await settle('2024-04-01');
    expect(short.lines.map((l) => l.componentCode)).not.toContain('GRATUITY');
    expect(await balance(owed)).toBe(0n);
    expect((await balance(expense)) - before).toBe(9_000_000n);
    // Death or disablement needs no minimum service: one and a half years pays for one.
    const died = await settle('2024-04-01', 'death');
    expect(
      died.lines
        .filter((l) => l.componentCode === 'GRATUITY')
        .reduce((t, l) => t + BigInt(l.amountMinor), 0n),
    ).toBe(1_500_000n);
    await post('/payroll/settlements', {
      employeeId: first.employeeId,
      exitReason: 'resigned',
    }).expect(400);
  });

  it('encashes what is left of leave in the settlement, once', async () => {
    await app
      .get(FeatureFlagsService)
      .setEnabled(tenant.tenantId, 'leave', true);
    const type = (
      await post('/leave/types', { name: 'Earned exit' }).expect(201)
    ).body.id as string;
    await post(`/leave/types/${type}/policies`, {
      effectiveFrom: '2025-04-01',
      accrual: 'monthly',
      annualUnits: 24_000,
      encashMaxUnits: 5_000,
    }).expect(201);
    const leaver = await employee();
    await post('/people/profiles', {
      employeeId: leaver,
      joiningDate: '2025-04-01',
    }).expect(201);
    await post(`/people/profiles/${leaver}/payroll-status`, {
      status: 'payroll',
      effectiveMonth: '2025-08',
    }).expect(201);
    await post(`/payroll/employees/${leaver}/assignments`, {
      structureId,
      effectiveFrom: '2025-04-01',
      currency: 'INR',
      values: [{ componentId: comp.BASIC, amountMinor: '3000000' }],
    }).expect(201);
    await patch(`/people/profiles/${leaver}`, {
      leavingDate: '2025-08-31',
    }).expect(200);
    const settle = async () =>
      (
        await post('/payroll/settlements', { employeeId: leaver }).expect(
          (r) => {
            if (r.status !== 201) throw new Error(JSON.stringify(r.body));
          },
        )
      ).body.payslips[0].lines as Array<{
        componentCode: string;
        amountMinor: string;
      }>;
    const paid = async () =>
      (await settle()).filter((l) => l.componentCode === 'ENCASHMENT');
    const first = await paid();
    // Five months at two days each.
    expect(first).toHaveLength(1);
    expect(first[0].amountMinor).toBe('1000000');
    expect((await paid()).map((l) => l.amountMinor)).toEqual([
      first[0].amountMinor,
    ]);
  });

  /** Someone on the payroll from a month, for the exit cases. */
  const worker = async (
    month: string,
    structure: () => string,
    basic = '3000000',
    joiningDate = '2025-04-01',
  ) => {
    const id = await employee();
    await post('/people/profiles', {
      employeeId: id,
      joiningDate,
    }).expect(201);
    await post(`/people/profiles/${id}/payroll-status`, {
      status: 'payroll',
      effectiveMonth: month,
    }).expect(201);
    await post(`/payroll/employees/${id}/assignments`, {
      structureId: structure(),
      effectiveFrom: joiningDate,
      currency: 'INR',
      values: [{ componentId: comp.BASIC, amountMinor: basic }],
    }).expect(201);
    return id;
  };
  const leaves = (id: string, leavingDate: string | null) =>
    patch(`/people/profiles/${id}`, { leavingDate }).expect(200);
  const ok = (status: number) => (r: { status: number; body: unknown }) => {
    if (r.status !== status) throw new Error(JSON.stringify(r.body));
  };
  const approveMonth = async (month: string) => {
    const run = (await post('/payroll/runs', { month }).expect(ok(201))).body;
    await post(`/payroll/runs/${run.id}/approve`, {
      idempotencyKey: `m-${month}`,
    }).expect(ok(201));
    return run;
  };

  it('settles after the month run: nothing owed, or only what the run missed', async () => {
    // Leave off: earlier cases left an encashable type that would be paid out here.
    await app
      .get(FeatureFlagsService)
      .setEnabled(tenant.tenantId, 'leave', false);
    const person = await worker('2025-07', () => structureId);
    await approveMonth('2025-07');
    await leaves(person, '2025-07-31');
    const settle = () => post('/payroll/settlements', { employeeId: person });
    const nothing = await settle().expect(ok(409));
    expect(nothing.body.message).toMatch(/Nothing to settle/);
    await post('/payroll/adjustments', {
      employeeId: person,
      kind: 'arrear',
      amountMinor: '70000',
      currency: 'INR',
      reason: 'Last claim',
      month: '2025-07',
      expenseLedgerId: netPay,
      payableLedgerId: netPay,
    }).expect(201);
    const run = (await settle().expect(ok(201))).body;
    expect(run.payslips[0].netMinor).toBe('70000');
    // Dropping it gives the adjustment back.
    await post(`/payroll/runs/${run.id}/discard`).expect(ok(200));
    expect((await settle().expect(ok(201))).body.payslips[0].netMinor).toBe(
      '70000',
    );
  });

  it('pays an adjustment once when a month draft had already claimed it', async () => {
    const person = await worker('2025-06', () => structureId);
    await post('/payroll/adjustments', {
      employeeId: person,
      kind: 'arrear',
      amountMinor: '80000',
      currency: 'INR',
      reason: 'Claim',
      month: '2025-06',
      expenseLedgerId: netPay,
      payableLedgerId: netPay,
    }).expect(201);
    const draft = (
      await post('/payroll/runs', { month: '2025-06' }).expect(ok(201))
    ).body;
    await leaves(person, '2025-06-30');
    const run = (
      await post('/payroll/settlements', { employeeId: person }).expect(ok(201))
    ).body;
    expect(
      run.payslips[0].lines.map(
        (l: { componentCode: string }) => l.componentCode,
      ),
    ).toContain('ARREAR');
    const month = (await get(`/payroll/runs/${draft.id}`).expect(200)).body;
    expect(
      month.payslips.map((p: { employeeId: string }) => p.employeeId),
    ).not.toContain(person);
    // Without the settlement the month draft would miss them, so it cannot be approved.
    await post(`/payroll/runs/${run.id}/discard`).expect(ok(200));
    await post(`/payroll/runs/${draft.id}/approve`, {
      idempotencyKey: 'jun',
    }).expect(409);
  });

  it('after the month run, pays gratuity alone and takes no loan from money already paid', async () => {
    const [grat] = (
      (await get('/payroll/structures').expect(200)).body as Array<{
        id: string;
        code: string;
      }>
    ).filter((x) => x.code === 'GRAT');
    const long = await worker(
      '2025-05',
      () => grat.id,
      '2600000',
      '2015-04-01',
    );
    const owing = await worker('2025-05', () => structureId);
    const [product] = (await get('/loans/products?search=EMPADV').expect(200))
      .body.rows as Array<{ id: string }>;
    const loan = (
      await post('/loans/accounts', {
        accountNo: 'ADV-LATE',
        productId: product.id,
        partyRef: 'Owing',
        counterpartyType: 'employee',
        employeeId: owing,
        principalMinor: '600000',
        currency: 'INR',
        rateBp: 0,
        termMonths: 6,
        startDate: '2025-05-01',
        penaltyBp: 2400,
      }).expect(ok(201))
    ).body.id as string;
    await post(`/loans/accounts/${loan}/disburse`, {
      date: '2025-05-01',
      idempotencyKey: 'late-d',
    }).expect(201);
    await approveMonth('2025-05');
    await leaves(long, '2025-05-31');
    await leaves(owing, '2025-05-31');
    const gratuity = (
      await post('/payroll/settlements', { employeeId: long }).expect(ok(201))
    ).body.payslips[0];
    expect(
      gratuity.lines.some(
        (l: { componentCode: string }) => l.componentCode === 'GRATUITY',
      ),
    ).toBe(true);
    // Their pay for May has gone out, and nothing else is owed to them: there is nothing to take the loan from.
    const none = await post('/payroll/settlements', {
      employeeId: owing,
    }).expect(ok(409));
    expect(none.body.message).toMatch(/Nothing to settle/);
    await post('/payroll/adjustments', {
      employeeId: owing,
      kind: 'arrear',
      amountMinor: '2000000',
      currency: 'INR',
      reason: 'Last claim',
      month: '2025-05',
      expenseLedgerId: netPay,
      payableLedgerId: netPay,
    }).expect(201);
    const run = (
      await post('/payroll/settlements', { employeeId: owing }).expect(ok(201))
    ).body;
    // The whole balance, with the penalty on what was overdue.
    expect(BigInt(run.loanRecoveries[0].amountMinor)).toBeGreaterThanOrEqual(
      600_000n,
    );
    const done = (
      await post(`/payroll/runs/${run.id}/approve`, {
        idempotencyKey: 'late',
      }).expect(ok(201))
    ).body;
    expect(done.recoveries).toEqual({ applied: 1, failed: [] });
  });

  it('counts leave afresh when the leaving date moves, moves back or is cancelled', async () => {
    await app
      .get(FeatureFlagsService)
      .setEnabled(tenant.tenantId, 'leave', true);
    const person = await worker('2025-04', () => structureId);
    const paid = async () => {
      const run = (
        await post('/payroll/settlements', { employeeId: person }).expect(
          ok(201),
        )
      ).body;
      return (
        run.payslips[0].lines as Array<{
          componentCode: string;
          amountMinor: string;
        }>
      )
        .filter((l) => l.componentCode === 'ENCASHMENT')
        .reduce((t, l) => t + BigInt(l.amountMinor), 0n);
    };
    await approveMonth('2025-04');
    await leaves(person, '2025-04-30');
    const april = await paid();
    expect(april).toBeGreaterThan(0n);
    await leaves(person, '2025-04-15');
    const earlier = await paid();
    expect(earlier).toBeGreaterThan(0n);
    expect(earlier).toBeLessThanOrEqual(april);
    await leaves(person, '2025-04-30');
    expect(await paid()).toBe(april);
    // Cancelled altogether: the days come back once the settlement is dropped.
    await leaves(person, null);
    const [draft] = (
      (await get('/payroll/runs?limit=100').expect(200)).body.rows as Array<{
        id: string;
        employeeId: string | null;
        status: string;
      }>
    ).filter((r) => r.employeeId === person && r.status === 'draft');
    await post(`/payroll/runs/${draft.id}/discard`).expect(ok(200));
    const { rows } = await app
      .get(TenantDbService, { strict: false })
      .withTenantDb(tenant, (db) =>
        db.execute<{ units: number }>(
          sql`select coalesce(sum(units), 0)::int as units from hr_leave_entries where employee_id = ${person} and period_key like 'x:%'`,
        ),
      );
    expect(rows[0].units).toBe(0);
  });

  it('takes an overdue loan with its penalty, and closes it', async () => {
    const person = await worker('2025-05', () => structureId);
    const [product] = (await get('/loans/products?search=EMPADV').expect(200))
      .body.rows as Array<{ id: string }>;
    const loan = (
      await post('/loans/accounts', {
        accountNo: 'ADV-OVERDUE',
        productId: product.id,
        partyRef: 'Overdue',
        counterpartyType: 'employee',
        employeeId: person,
        principalMinor: '600000',
        currency: 'INR',
        rateBp: 0,
        termMonths: 6,
        startDate: '2025-02-01',
        penaltyBp: 2400,
      }).expect(ok(201))
    ).body.id as string;
    await post(`/loans/accounts/${loan}/disburse`, {
      date: '2025-02-01',
      idempotencyKey: 'overdue-d',
    }).expect(201);
    await leaves(person, '2025-05-31');
    const run = (
      await post('/payroll/settlements', { employeeId: person }).expect(ok(201))
    ).body;
    expect(BigInt(run.loanRecoveries[0].amountMinor)).toBeGreaterThan(600_000n);
    expect((await get(`/payroll/runs/${run.id}`).expect(200)).body.payBy).toBe(
      '2025-06-02',
    );
    const done = (
      await post(`/payroll/runs/${run.id}/approve`, {
        idempotencyKey: 'overdue',
      }).expect(ok(201))
    ).body;
    expect(done.recoveries).toEqual({ applied: 1, failed: [] });
    const after = (await get(`/loans/accounts/${loan}`).expect(200)).body;
    expect(after.status).toBe('closed');
  });

  it('pays only the earned part of a yearly grant, even after the year has closed', async () => {
    const flags = app.get(FeatureFlagsService);
    await flags.setEnabled(tenant.tenantId, 'leave', true);
    const { yearStartMonth } = (await get('/leave/settings').expect(200))
      .body as { yearStartMonth: number };
    // Half of the 2025 leave year.
    const day = (month: number, dom: number) =>
      new Date(Date.UTC(2025, month, dom)).toISOString().slice(0, 10);
    const joined = day(yearStartMonth - 1, 1);
    const left = day(yearStartMonth + 5, 0);
    const type = (
      await post('/leave/types', { name: 'Annual exit' }).expect(201)
    ).body.id as string;
    await post(`/leave/types/${type}/policies`, {
      effectiveFrom: '2024-01-01',
      accrual: 'yearly',
      annualUnits: 12_000,
      encashMaxUnits: 1_000,
    }).expect(201);
    const person = await worker(
      left.slice(0, 7),
      () => structureId,
      '3000000',
      joined,
    );
    // Grants the whole year and closes it, before anyone knows they are leaving.
    await post('/leave/accruals/run').expect(ok(200));
    await leaves(person, left);
    await post('/payroll/settlements', { employeeId: person }).expect(ok(201));
    const { rows } = await app
      .get(TenantDbService, { strict: false })
      .withTenantDb(tenant, (db) =>
        db.execute<{ units: number }>(
          sql`select units from hr_leave_entries where employee_id = ${person} and leave_type_id = ${type} and kind = 'encashment'`,
        ),
      );
    expect(rows).toHaveLength(1);
    expect(-rows[0].units).toBeGreaterThan(5_000);
    expect(-rows[0].units).toBeLessThan(7_000);
  });

  it('settles a leaver mid-month with attendance on, freezing only their days', async () => {
    const person = await worker(
      '2025-03',
      () => structureId,
      '3000000',
      '2025-01-01',
    );
    const colleague = await worker(
      '2025-03',
      () => structureId,
      '3000000',
      '2025-01-01',
    );
    await app
      .get(FeatureFlagsService)
      .setEnabled(tenant.tenantId, 'attendance', true);
    await app
      .get(FeatureFlagsService)
      .setEnabled(tenant.tenantId, 'leave', false);
    await patch('/attendance/settings', { trackingFrom: '2025-03-01' }).expect(
      200,
    );
    const shiftId = (
      await post('/attendance/shifts', {
        name: 'Day',
        segments: [{ start: 540, end: 1080 }],
        fullDayMinutes: 480,
        halfDayMinutes: 240,
      }).expect(ok(201))
    ).body.id;
    await post('/attendance/shift-assignments', {
      shiftId,
      targetType: 'default',
      fromDate: '2025-03-01',
    }).expect(ok(201));
    await leaves(person, '2025-03-14');
    const settle = () => post('/payroll/settlements', { employeeId: person });
    const refused = await settle().expect(ok(409));
    expect(refused.body.message).toMatch(/Lock their attendance/);
    const punch = (employeeId: string, punchedAt: string) =>
      post('/attendance/punches', { employeeId, punchedAt });
    await punch(person, '2025-03-03T09:00:00Z').expect(201);
    await punch(person, '2025-03-03T18:00:00Z').expect(201);
    await post(`/attendance/periods/2025-03/people/${person}`, {
      upTo: '2025-03-14',
    }).expect(ok(201));
    // Their days are closed; everyone else's are not.
    await punch(person, '2025-03-04T09:00:00Z').expect(409);
    await punch(colleague, '2025-03-04T09:00:00Z').expect(201);
    const run = (await settle().expect(ok(201))).body;
    // Present on one of the ten working days to the 14th: the absences are not paid.
    expect(run.payslips[0].unpaidDays).toBeGreaterThan(0);
    await post(`/payroll/runs/${run.id}/approve`, {
      idempotencyKey: 'mid',
    }).expect(ok(201));
    const frozen = async () =>
      (
        await app
          .get(TenantDbService, { strict: false })
          .withTenantDb(tenant, (db) =>
            db.execute<{ employee_id: string; unpaid_units: number }>(
              sql`select employee_id, unpaid_units from hr_attendance_summaries where month = '2025-03'`,
            ),
          )
      ).rows;
    const [alone, ...rest] = await frozen();
    expect(rest).toHaveLength(0);
    expect(alone.employee_id).toBe(person);
    const lock = () =>
      post('/attendance/periods', {
        month: '2025-03',
        acceptMissingPunches: true,
        acceptUnpaidOvertime: true,
      }).expect(ok(201));
    await lock();
    const all = await frozen();
    expect(all.find((r) => r.employee_id === person)).toEqual(alone);
    expect(all.map((r) => r.employee_id)).toContain(colleague);
    await post(`/attendance/periods/2025-03/people/${person}/reopen`, {
      reason: 'wrong',
    }).expect(409);
    await post('/attendance/periods/2025-03/reopen', {
      reason: 'again',
    }).expect(ok(200));
    expect(await frozen()).toEqual([alone]);
    // Their settlement is approved, so their frozen days can no longer be opened.
    const held = await post(
      `/attendance/periods/2025-03/people/${person}/reopen`,
      {
        reason: 'too late',
      },
    ).expect(409);
    expect(held.body.message).toMatch(/already approved/);
    // The exit is cancelled: the month takes their whole month, not the half that was frozen.
    await leaves(person, null);
    await lock();
    const whole = (await frozen()).find((r) => r.employee_id === person)!;
    expect(whole.unpaid_units).toBeGreaterThan(alone.unpaid_units);
  });

  it('moves to the new provident fund ceiling from 17 September 2026', async () => {
    const flags = app.get(FeatureFlagsService);
    await flags.setEnabled(tenant.tenantId, 'attendance', false);
    await flags.setEnabled(tenant.tenantId, 'leave', false);
    const db = app.get(TenantDbService, { strict: false });
    const settled = async (leftOn: string) => {
      const person = await worker(
        '2026-09',
        () => structureId,
        '5000000',
        '2026-09-01',
      );
      await leaves(person, leftOn);
      const run = (
        await post('/payroll/settlements', { employeeId: person }).expect(
          ok(201),
        )
      ).body;
      return {
        person,
        pf: run.payslips[0].lines.find(
          (l: { componentCode: string }) => l.componentCode === 'PF_EE',
        ).amountMinor as string,
        warnings: (run.payslips[0].warnings as { code: string }[]).map(
          (w) => w.code,
        ),
      };
    };
    // A tenant who installed before the change is warned, and keeps the old ceiling until they install it.
    await db.withTenantDb(tenant, (tx) =>
      tx.execute(
        sql`delete from pr_rule_packs where effective_from = '2026-09-17'`,
      ),
    );
    const stale = await settled('2026-09-30');
    expect(stale.pf).toBe('180000');
    expect(stale.warnings).toContain('RULES_OUTDATED');
    // The tenant's own choice is carried into the new row.
    await db.withTenantDb(tenant, (tx) =>
      tx.execute(
        sql`update pr_rule_packs set value = jsonb_set(value, '{employeeBp}', '1000') where key = 'pf'`,
      ),
    );
    await post('/payroll/rules/install').expect(201);
    // 16 days under 15,000 and 14 under 25,000, at the tenant's 10%.
    const whole = await settled('2026-09-30');
    expect(whole.pf).toBe('196700');
    expect(whole.warnings).not.toContain('RULES_OUTDATED');
    await db.withTenantDb(tenant, (tx) =>
      tx.execute(
        sql`update pr_rule_packs set value = jsonb_set(value, '{employeeBp}', '1200') where key = 'pf'`,
      ),
    );
    expect((await settled('2026-09-14')).pf).toBe('180000');
  });

  it('keeps someone in ESI to the end of the contribution period', async () => {
    await app
      .get(FeatureFlagsService)
      .setEnabled(tenant.tenantId, 'attendance', false);
    const component = async (code: string) =>
      (
        await post('/payroll/components', {
          code,
          name: code,
          kind: 'deduction',
          calc: 'statutory',
          statutory: 'esi_employee',
          payableLedgerId: netPay,
        }).expect(ok(201))
      ).body.id as string;
    const ee = await component('ESI_T');
    const structure = (
      await post('/payroll/structures', {
        code: 'ESIT',
        name: 'With ESI',
        componentIds: [comp.BASIC, ee],
      }).expect(ok(201))
    ).body.id as string;
    // April to September is one period. Under the ceiling in May, over it from June.
    const person = await worker(
      '2024-05',
      () => structure,
      '2000000',
      '2024-01-01',
    );
    const esi = async (month: string) => {
      const run = (await post('/payroll/runs', { month }).expect(ok(201))).body;
      const amount = (
        run.payslips as Array<{
          employeeId: string;
          lines: Array<{ componentCode: string; amountMinor: string }>;
        }>
      )
        .find((p) => p.employeeId === person)!
        .lines.find((l) => l.componentCode === 'ESI_T')?.amountMinor;
      await post(`/payroll/runs/${run.id}/approve`, {
        idempotencyKey: `esi-${month}`,
      }).expect(ok(201));
      return amount;
    };
    expect(await esi('2024-05')).toBe('15000');
    await post(`/payroll/employees/${person}/assignments`, {
      structureId: structure,
      effectiveFrom: '2024-06-01',
      currency: 'INR',
      values: [{ componentId: comp.BASIC, amountMinor: '4000000' }],
    }).expect(ok(201));
    expect(await esi('2024-06')).toBe('30000');
    // The June deposit is owed until 15 July; its reminder goes once.
    const compliance = app.get(ComplianceService, { strict: false });
    const context = { ...tenant, enabledFeatures: new Set<string>() };
    expect(await compliance.upcoming(context, '2024-07-10')).toContainEqual({
      code: 'esi',
      month: '2024-06',
      dueOn: '2024-07-15',
    });
    expect(await compliance.upcoming(context, '2024-07-16')).not.toContainEqual(
      expect.objectContaining({ code: 'esi', month: '2024-06' }),
    );
    await get('/payroll/compliance-dues').expect(200);
    await put('/payroll/settings', {
      complianceAlertEmails: ['not-an-email'],
    }).expect(400);
    // The month's contribution sheet asks for the insurance number first, then carries it.
    await post('/payroll/esi-return', { month: '2024-06' }).expect(409);
    await put(`/people/profiles/${person}/identifiers`, {
      kind: 'insurance',
      value: '3100000001',
    }).expect(200);
    const sheet = await app
      .get(EsiReturnService, { strict: false })
      .file({ ...tenant, userId: tenant.userId }, '2024-06');
    expect(sheet.content).toMatch(/3100000001,[^,]+,30,40000,,/);
    expect(await esi('2024-10')).toBeUndefined();
    // Over the ceiling and joining mid-month, or with days unpaid: a small part month does not bring them in.
    const late = await worker(
      '2024-11',
      () => structure,
      '4000000',
      '2024-11-25',
    );
    const run = (
      await post('/payroll/runs', { month: '2024-11' }).expect(ok(201))
    ).body;
    const slip = run.payslips.find(
      (p: { employeeId: string }) => p.employeeId === late,
    );
    expect(Number(slip.grossMinor)).toBeLessThan(2_100_000);
    expect(
      slip.lines.map((l: { componentCode: string }) => l.componentCode),
    ).not.toContain('ESI_T');
    await post(`/payroll/runs/${run.id}/approve`, {
      idempotencyKey: 'esi-late',
    }).expect(ok(201));
    // Days unpaid: the same full wage decides it.
    const thin = (
      await post('/payroll/runs', {
        month: '2024-12',
        unpaid: [{ employeeId: late, days: 25 }],
      }).expect(ok(201))
    ).body.payslips.find((p: { employeeId: string }) => p.employeeId === late);
    expect(
      thin.lines.map((l: { componentCode: string }) => l.componentCode),
    ).not.toContain('ESI_T');
    // A raise back-dated into May reverses May's contribution, which then gives June no cover.
    const raised = await worker(
      '2023-05',
      () => structure,
      '2000000',
      '2023-01-01',
    );
    await approveMonth('2023-05');
    await post(`/payroll/employees/${raised}/assignments`, {
      structureId: structure,
      effectiveFrom: '2023-05-01',
      currency: 'INR',
      values: [{ componentId: comp.BASIC, amountMinor: '4000000' }],
    }).expect(ok(201));
    const fix = (
      await post('/payroll/runs', {
        month: '2023-05',
        supplementary: true,
        employeeIds: [raised],
      }).expect(ok(201))
    ).body;
    await post(`/payroll/runs/${fix.id}/approve`, {
      idempotencyKey: 'esi-fix',
    }).expect(ok(201));
    const june = (await approveMonth('2023-06')).payslips.find(
      (p: { employeeId: string }) => p.employeeId === raised,
    );
    expect(
      june.lines.map((l: { componentCode: string }) => l.componentCode),
    ).not.toContain('ESI_T');
  });

  it('writes the provident fund return for a month, once every member has a UAN', async () => {
    const flags = app.get(FeatureFlagsService);
    await flags.setEnabled(tenant.tenantId, 'attendance', false);
    await flags.setEnabled(tenant.tenantId, 'leave', false);
    const person = await worker(
      '2022-05',
      () => structureId,
      '2000000',
      '2022-01-01',
    );
    await approveMonth('2022-05');
    const file = () => post('/payroll/ecr', { month: '2022-05' });
    const refused = await file().expect(ok(409));
    expect(refused.body.message).toMatch(/Record the UAN/);
    const everyone = (
      (await get('/payroll/runs?limit=100').expect(200)).body.rows as Array<{
        id: string;
        month: string;
      }>
    ).find((r) => r.month === '2022-05')!;
    const slips = (await get(`/payroll/runs/${everyone.id}`).expect(200)).body
      .payslips as Array<{ employeeId: string }>;
    for (const [i, s] of slips.entries())
      await put(`/people/profiles/${s.employeeId}/identifiers`, {
        kind: 'uan',
        value: String(100900000000 + i),
      }).expect(ok(200));
    await file().expect(ok(201));
    const made = await app
      .get(EcrService, { strict: false })
      .file({ ...tenant, userId: tenant.userId }, '2022-05');
    const mine = made.content
      .split('\r\n')
      .find((l) =>
        l.startsWith(
          String(
            100900000000 + slips.findIndex((s) => s.employeeId === person),
          ),
        ),
      )!;
    // Wages capped at the ceiling; 1,800 from the member, all of the employer's 1,800 with no pension component.
    expect(mine.split('#~#').slice(3)).toEqual([
      '15000',
      '0',
      '0',
      '1800',
      '0',
      '1800',
      '0',
      '0',
    ]);
  });

  it('leaves an audit entry for every kind of payroll change', async () => {
    const actions = async () =>
      (
        (await get('/audit-trail?limit=200').expect(200)).body.rows as Array<{
          action: string;
          outcome: string;
        }>
      ).map((r) => r.action);
    // The settlement, discard, approval, lock and file requests of the cases above.
    await post('/payroll/runs/00000000-0000-4000-8000-000000000000/discard');
    await new Promise((r) => setTimeout(r, 500));
    const seen = (await actions()).join('\n');
    for (const route of [
      'payroll/runs/:id/discard',
      'payroll/ecr',
      'payroll/runs/:id/approve',
    ])
      expect(seen).toContain(route);
  });

  it('files a corrected month: wages from the last run, contributions summed, nobody left out', async () => {
    const flags = app.get(FeatureFlagsService);
    await flags.setEnabled(tenant.tenantId, 'attendance', false);
    await flags.setEnabled(tenant.tenantId, 'leave', false);
    const db = app.get(TenantDbService, { strict: false });
    const part = async (code: string, statutory: string) =>
      (
        await post('/payroll/components', {
          code,
          name: code,
          kind: 'employer',
          calc: 'statutory',
          statutory,
          expenseLedgerId: netPay,
          payableLedgerId: netPay,
        }).expect(ok(201))
      ).body.id as string;
    const structure = (
      await post('/payroll/structures', {
        code: 'PFEPS',
        name: 'With pension',
        componentIds: [
          comp.BASIC,
          comp.PF_EE,
          comp.PF_ER,
          await part('EPS_T', 'eps_employer'),
        ],
      }).expect(ok(201))
    ).body.id as string;
    const person = await worker(
      '2026-12',
      () => structure,
      '3000000',
      '2026-12-01',
    );
    await put(`/people/profiles/${person}/identifiers`, {
      kind: 'uan',
      value: '200900000001',
    }).expect(ok(200));
    await db.withTenantDb(tenant, (tx) =>
      tx.execute(
        sql`delete from pr_rule_packs where effective_from = '2026-09-17'`,
      ),
    );
    await leaves(person, '2026-12-25');
    const first = (
      await post('/payroll/settlements', { employeeId: person }).expect(ok(201))
    ).body;
    await post(`/payroll/runs/${first.id}/approve`, {
      idempotencyKey: 'ecr-a',
    }).expect(ok(201));
    await post('/payroll/rules/install').expect(201);
    await post('/payroll/adjustments', {
      employeeId: person,
      kind: 'arrear',
      amountMinor: '10000',
      currency: 'INR',
      reason: 'Late claim',
      month: '2026-12',
      expenseLedgerId: netPay,
      payableLedgerId: netPay,
    }).expect(201);
    await leaves(person, '2026-12-24');
    const second = (
      await post('/payroll/settlements', { employeeId: person }).expect(ok(201))
    ).body;
    await post(`/payroll/runs/${second.id}/approve`, {
      idempotencyKey: 'ecr-b',
    }).expect(ok(201));
    // Others were paid in December by earlier cases: the file needs everyone's number.
    const others = await db.withTenantDb(tenant, (tx) =>
      tx.execute<{ employee_id: string }>(
        sql`select distinct p.employee_id from pr_payslips p join pr_runs r on r.id = p.run_id where r.month = '2026-12' and r.status <> 'draft' and p.employee_id <> ${person}`,
      ),
    );
    for (const [i, o] of others.rows.entries())
      await put(`/people/profiles/${o.employee_id}/identifiers`, {
        kind: 'uan',
        value: String(300900000000 + i),
      });
    const file = await app
      .get(EcrService, { strict: false })
      .file(tenant, '2026-12');
    const fields = file.content
      .split('\r\n')
      .find((l) => l.startsWith('200900000001'))!
      .split('#~#');
    // 24 of 31 days of 30,000 is 23,225.81: under the new ceiling, so the wages are the pay itself.
    expect(fields[3]).toBe(fields[4]);
    expect(Number(fields[4])).toBeGreaterThan(15_000);
    const [ee, pension, employer] = fields.slice(6, 9).map(Number);
    expect(ee).toBe(Math.round(Number(fields[3]) * 0.12));
    expect(pension + employer).toBe(ee);
    expect(pension).toBe(Math.round(Number(fields[4]) * 0.0833));
  });

  it('taxes by what the employee declared, under the old regime only', async () => {
    const flags = app.get(FeatureFlagsService);
    await flags.setEnabled(tenant.tenantId, 'attendance', false);
    await flags.setEnabled(tenant.tenantId, 'leave', false);
    const tds = (
      await post('/payroll/components', {
        code: 'TDS_T',
        name: 'Income tax',
        kind: 'deduction',
        calc: 'statutory',
        statutory: 'tds',
        payableLedgerId: netPay,
      }).expect(ok(201))
    ).body.id as string;
    const structure = (
      await post('/payroll/structures', {
        code: 'TAXDECL',
        name: 'Taxed',
        componentIds: [comp.BASIC, tds],
      }).expect(ok(201))
    ).body.id as string;
    // The owner is the signed-in person; link a payroll employee to them.
    const person = await worker(
      '2022-07',
      () => structure,
      '20000000',
      '2022-01-01',
    );
    const [prepared] = (await get('/payroll/runs').expect(200)).body.rows as [
      { preparedBy: string },
    ];
    await put(`/people/profiles/${person}/user-link`, {
      userId: prepared.preparedBy,
    }).expect(ok(200));
    const tax = async (month: string) => {
      const run = (await post('/payroll/runs', { month }).expect(ok(201))).body;
      const line = run.payslips
        .find((p: { employeeId: string }) => p.employeeId === person)
        .lines.find(
          (l: { componentCode: string }) => l.componentCode === 'TDS_T',
        );
      return Number(line?.amountMinor ?? 0);
    };
    const declare = (body: object) =>
      put('/payroll/me/declaration', {
        year: 2022,
        items: [],
        rent: [],
        ...body,
      });
    const oldPlain = await declare({ regime: 'old' })
      .expect(ok(200))
      .then(() => tax('2022-07'));
    await declare({
      regime: 'old',
      items: [{ code: 'SAVINGS', amountMinor: '90000000' }],
      submit: true,
    }).expect(ok(200));
    const oldClaimed = await tax('2022-07');
    // Held to 1.5 lakh however much is declared: 30% and cess is 46,800 a year, over the 9 months left.
    expect(oldPlain - oldClaimed).toBe(520_000);
    await declare({
      regime: 'new',
      items: [{ code: 'SAVINGS', amountMinor: '90000000' }],
      submit: true,
    }).expect(ok(200));
    const fresh = await tax('2022-07');
    await declare({ regime: 'new' }).expect(ok(200));
    expect(await tax('2022-07')).toBe(fresh);
    // Past the cut-off only what was verified counts, and nobody verifies their own.
    await declare({
      regime: 'old',
      items: [{ code: 'SAVINGS', amountMinor: '15000000' }],
      submit: true,
    }).expect(ok(200));
    await put('/payroll/settings', { proofCutoffMonth: 7 }).expect(ok(200));
    expect(await tax('2022-07')).toBe(oldPlain);
    await put('/payroll/settings', { proofCutoffMonth: null }).expect(ok(200));
    const [mine] = (
      await get('/payroll/declarations?taxYear=2022').expect(ok(200))
    ).body as Array<{ id: string }>;
    await post(`/payroll/declarations/${mine.id}/verify`, {
      items: [{ code: 'SAVINGS', approvedMinor: '15000000' }],
      rent: [],
    }).expect(ok(403));
    await declare({
      regime: 'old',
      rent: [
        {
          fromMonth: '2022-04',
          toMonth: '2023-03',
          monthlyRentMinor: '5000000',
          city: 'Mumbai',
        },
      ],
      submit: true,
    }).expect(ok(400));
    // Their own payslips: nothing until the run is approved.
    const before = (await get('/payroll/me/payslips').expect(ok(200))).body;
    expect(before).toEqual([]);
    const run = await approveMonth('2022-07');
    // Told by email that it is there, with no amounts in the message.
    // The worker tells them by email, once however often its job runs, with no amounts.
    const told = () =>
      app.get(PayslipNoticeService, { strict: false }).send(
        {
          tenantId: tenant.tenantId,
          tenantSlug: tenant.slug,
          schemaName: tenant.schemaName,
        } as never,
        run.id,
        '2022-07',
      );
    expect(await told()).toEqual({ sent: 1 });
    expect(await told()).toEqual({ sent: 0 });
    const sent = (await get('/notifications?limit=100').expect(ok(200))).body;
    expect(JSON.stringify(sent)).toContain('Your payslip for 2022-07');
    const after = (await get('/payroll/me/payslips').expect(ok(200))).body;
    expect(after.map((p: { month: string }) => p.month)).toEqual(['2022-07']);
    await get(`/payroll/me/payslips/${run.id}/pdf`).expect(200);
    await put(`/people/profiles/${person}/user-link`, { userId: null }).expect(
      ok(200),
    );
  });

  it('gives rent relief through a run, verifies with a second person and holds corrections to it', async () => {
    const byCode = async (code: string) =>
      (
        (await get('/payroll/components').expect(ok(200))).body as Array<{
          id: string;
          code: string;
        }>
      ).find((c) => c.code === code)!.id;
    const make = async (body: object) =>
      (await post('/payroll/components', body).expect(ok(201))).body
        .id as string;
    const hra = await make({
      code: 'HRA_T',
      name: 'Rent allowance',
      kind: 'earning',
      calc: 'formula',
      formula: 'BASIC * 0.4',
      tags: ['hra'],
      countsInGross: true,
      taxable: true,
      expenseLedgerId: (
        (await get('/payroll/components').expect(ok(200))).body as Array<{
          code: string;
          expenseLedgerId: string;
        }>
      ).find((c) => c.code === 'BASIC')!.expenseLedgerId,
    });
    const structure = (
      await post('/payroll/structures', {
        code: 'RENTED',
        name: 'Rented',
        componentIds: [comp.BASIC, hra, comp.PF_EE, await byCode('TDS_T')],
      }).expect(ok(201))
    ).body.id as string;
    const person = await worker(
      '2023-07',
      () => structure,
      '20000000',
      '2023-07-01',
    );
    const [prepared] = (await get('/payroll/runs').expect(200)).body.rows as [
      { preparedBy: string },
    ];
    await put(`/people/profiles/${person}/user-link`, {
      userId: prepared.preparedBy,
    }).expect(ok(200));
    const slipIn = async (runId: string) =>
      (
        (await get(`/payroll/runs/${runId}`).expect(ok(200))).body
          .payslips as Array<{
          employeeId: string;
          lines: { componentCode: string; amountMinor: string }[];
          inputs: { tax: { regime: string; reliefsMinor: string } };
        }>
      ).find((p) => p.employeeId === person)!;
    const taxOf = async (id: string) =>
      Number(
        (await slipIn(id)).lines.find((l) => l.componentCode === 'TDS_T')!
          .amountMinor,
      );
    const declare = (body: object) =>
      put('/payroll/me/declaration', {
        year: 2023,
        regime: 'old',
        items: [],
        rent: [],
        submit: true,
        ...body,
      });
    const prepare = async () => {
      const again = (
        await post('/payroll/runs', { month: '2023-07' }).expect(ok(201))
      ).body as { id: string };
      return again.id;
    };
    await declare({}).expect(ok(200));
    // 2.8 lakh a month over 9 months, less own provident fund and the standard deduction, old regime.
    const bare = await taxOf(await prepare());
    expect(bare).toBe(6_339_840);
    const rent = {
      fromMonth: '2023-07',
      toMonth: '2024-03',
      monthlyRentMinor: '6000000',
      city: 'Bombay',
      landlordPan: 'ABCDE1234F',
    };
    const saved = (
      await declare({
        rent: [rent],
        previousIncomeMinor: '30000000',
        previousTdsMinor: '1000000',
      }).expect(ok(200))
    ).body as { id: string; rent: { id: string; hasLandlordPan: boolean }[] };
    expect(saved.rent[0].hasLandlordPan).toBe(true);
    // A proof behind the rent: the employee adds it, the verifier reads it.
    const upload = (claim: string) =>
      auth(api().post('/api/v1/payroll/me/declaration/proofs'))
        .field('year', '2023')
        .field('claim', claim)
        .attach('file', Buffer.from('%PDF-1.4 receipt'), {
          filename: 'receipt.pdf',
          contentType: 'application/pdf',
        });
    await upload('HOME_LOAN').expect(ok(400));
    const proofs = (await upload(saved.rent[0].id).expect(ok(201))).body as {
      id: string;
      claim: string;
    }[];
    expect(proofs).toHaveLength(1);
    await get(`/payroll/declarations/proofs/${proofs[0].id}`).expect(200);
    await get(`/payroll/me/declaration/proofs/${proofs[0].id}`).expect(200);
    const [kept] = (
      await get(`/people/profiles/${person}/documents`).expect(ok(200))
    ).body as { id: string }[];
    await auth(
      api().delete(`/api/v1/people/profiles/${person}/documents/${kept.id}`),
    ).expect(ok(400));

    // Editing without sending the number again keeps it.
    const { landlordPan: _, ...noPan } = rent;
    const edited = (
      await declare({
        rent: [{ ...noPan, id: saved.rent[0].id }],
        previousIncomeMinor: '30000000',
        previousTdsMinor: '1000000',
      }).expect(ok(200))
    ).body as { rent: { id: string; hasLandlordPan: boolean }[] };
    expect(edited.rent[0]).toMatchObject({
      id: saved.rent[0].id,
      hasLandlordPan: true,
    });
    const rented = await taxOf(await prepare());
    // Rent over a tenth of basic is 40,000 a month exempt; the earlier employer adds 3 lakh and 10,000 paid.
    expect(rented).toBe(6_020_729);

    // Someone else verifies; every claim needs a decision.
    await put(`/people/profiles/${person}/user-link`, { userId: null }).expect(
      ok(200),
    );
    const verify = (body: object) =>
      post(`/payroll/declarations/${saved.id}/verify`, body);
    await verify({ items: [], rent: [] }).expect(ok(400));
    await verify({
      items: [],
      rent: [{ id: saved.rent[0].id, approvedMinor: '6000000' }],
      previousIncomeMinor: '30000000',
      previousTdsMinor: '1000000',
    }).expect(ok(200));
    await put(`/people/profiles/${person}/user-link`, {
      userId: prepared.preparedBy,
    }).expect(ok(200));
    await declare({}).expect(ok(409));
    expect(await taxOf(await prepare())).toBe(rented);

    // A correction keeps what the month was taxed with, whatever is declared since.
    const first = await approveMonth('2023-07');
    const before = (await slipIn(first.id)).inputs.tax;
    // The next month counts July as paid and projects the rest: the same monthly tax.
    const august = (
      await post('/payroll/runs', { month: '2023-08' }).expect(ok(201))
    ).body as { id: string };
    expect(await taxOf(august.id)).toBe(6_020_729);
    await put(`/people/profiles/${person}/user-link`, { userId: null }).expect(
      ok(200),
    );
    await post(`/payroll/declarations/${saved.id}/reopen`).expect(ok(200));
    await put(`/people/profiles/${person}/user-link`, {
      userId: prepared.preparedBy,
    }).expect(ok(200));
    await declare({ regime: 'new' }).expect(ok(200));
    await post('/payroll/adjustments', {
      employeeId: person,
      month: '2023-07',
      kind: 'arrear',
      currency: 'INR',
      reason: 'Missed pay',
      amountMinor: '1000000',
      expenseLedgerId: netPay,
      payableLedgerId: netPay,
    }).expect(ok(201));
    const fix = (
      await post('/payroll/runs', {
        month: '2023-07',
        supplementary: true,
        employeeIds: [person],
      }).expect(ok(201))
    ).body as { id: string };
    expect((await slipIn(fix.id)).inputs.tax).toEqual(before);
    // Only the arrear is taxed further: 10,000 at 30% and cess is 3,120, spread over the 9 months left.
    expect(await taxOf(fix.id)).toBe(34_667);
    await put(`/people/profiles/${person}/user-link`, { userId: null }).expect(
      ok(200),
    );
  });

  it('gives a quarter of salary tax only when deposits match and every PAN is known', async () => {
    const quarter = () =>
      post('/payroll/tds-return', { year: 2023, quarter: 2 });
    // August of the earlier case was only prepared, so the quarter holds July and its correction.
    await quarter().expect(ok(409));
    await put('/payroll/settings', {
      employerTan: 'CALA12345B',
      employerPan: 'ABCDE1234F',
    }).expect(ok(200));
    const short = await quarter().expect(409);
    const months = [
      ...(short.body.message as string).matchAll(
        /(\d{4}-\d{2}) withheld ([\d.]+)/g,
      ),
    ];
    expect(months.length).toBeGreaterThan(0);
    for (const [i, [, month, tax]] of months.entries())
      await post('/payroll/challans', {
        bsrCode: '0001234',
        serial: String(i + 1),
        depositedOn: '2023-08-07',
        amountMinor: tax.replace('.', ''),
        currency: 'INR',
        allocations: [{ month, amountMinor: tax.replace('.', '') }],
      }).expect(ok(201));
    const noPan = await quarter().expect(409);
    expect(noPan.body.message).toMatch(/Record the PAN of/);
  });

  it('taxes a benefit in kind without paying it, and prints the year', async () => {
    const tds = (
      (await get('/payroll/components').expect(ok(200))).body as Array<{
        id: string;
        code: string;
      }>
    ).find((c) => c.code === 'TDS_T')!.id;
    const structure = (
      await post('/payroll/structures', {
        code: 'BENEFIT',
        name: 'With benefits',
        componentIds: [comp.BASIC, tds],
      }).expect(ok(201))
    ).body.id as string;
    const person = await worker(
      '2023-11',
      () => structure,
      '60000000',
      '2023-11-01',
    );
    const slip = async () => {
      const run = (
        await post('/payroll/runs', { month: '2023-11' }).expect(ok(201))
      ).body as {
        payslips: Array<{
          employeeId: string;
          grossMinor: string;
          netMinor: string;
          taxableMinor: string;
          tdsMinor: string;
        }>;
      };
      return run.payslips.find((p) => p.employeeId === person)!;
    };
    const before = await slip();
    const benefit = {
      employeeId: person,
      month: '2023-11',
      kind: 'car',
      valueMinor: '6000000',
      recoveredMinor: '1000000',
      currency: 'INR',
    };
    await post('/payroll/perquisites', {
      ...benefit,
      recoveredMinor: '7000000',
    }).expect(ok(400));
    const added = (await post('/payroll/perquisites', benefit).expect(ok(201)))
      .body as { id: string };
    const after = await slip();
    expect(after.grossMinor).toBe(before.grossMinor);
    expect(BigInt(after.taxableMinor) - BigInt(before.taxableMinor)).toBe(
      5_000_000n,
    );
    expect(BigInt(after.tdsMinor)).toBeGreaterThan(BigInt(before.tdsMinor));
    expect(BigInt(after.netMinor) + BigInt(after.tdsMinor)).toBe(
      BigInt(before.netMinor) + BigInt(before.tdsMinor),
    );
    await approveMonth('2023-11');
    await auth(api().delete(`/api/v1/payroll/perquisites/${added.id}`)).expect(
      ok(409),
    );
    await get(`/payroll/employees/${person}/statement?year=2023`).expect(200);
    await get(`/payroll/employees/${person}/statement?year=2019`).expect(404);
  });

  it('adds the default earnings that are missing, once', async () => {
    const first = (await post('/payroll/components/install').expect(201)).body;
    expect([...first.added].sort()).toEqual([
      'CONVEYANCE',
      'DA',
      'MEDICAL',
      'SPECIAL',
    ]);
    const again = (await post('/payroll/components/install').expect(201)).body;
    expect(again.added).toEqual([]);
  });
});
