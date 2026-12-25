import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { minorToDecimal } from '@boilerplate/contracts';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { IdentifiersService } from '../people';
import { LegalEntitiesService } from '../../core/org';
import { PayrollCompaniesService } from './companies.service';
import { companyKey, MAIN_COMPANY } from './domain/companies';
import { quarterMonths, unmatched } from './domain/tds-return';
import type { ChallanDto } from './dto/tds-return.dto';
import { prChallanAllocation, prTdsChallan } from './entities/challan';
import { prPayslip, prRun } from './entities/payroll';
import { PayrollSettingsService } from './payroll-settings.service';
import { PayrollRulesService } from './rules.service';

const NAMED = 10;
const LAST_QUARTER = 4;
const INR = 'INR';

interface SavedTax {
  regime: string | null;
  previousIncomeMinor: string;
  previousTdsMinor: string;
  parts?: Record<string, string>;
}

const listed = (who: string[]) =>
  `${who.slice(0, NAMED).join(', ')}${who.length > NAMED ? ` and ${who.length - NAMED} more` : ''}`;

/**
 * The figures of a quarter's salary tax statement, to be keyed or converted into the filing utility. This is not the
 * portal's file format.
 */
@Injectable()
export class TdsReturnService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly clock: TenantClock,
    private readonly identifiers: IdentifiersService,
    private readonly settings: PayrollSettingsService,
    private readonly rules: PayrollRulesService,
    private readonly companies: PayrollCompaniesService,
    private readonly entities: LegalEntitiesService,
  ) {}

  challans(tenant: TenantContext, company?: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const challans = await db
        .select()
        .from(prTdsChallan)
        .orderBy(desc(prTdsChallan.depositedOn));
      const allocations = await db.select().from(prChallanAllocation);
      const own = company
        ? challans.filter((c) => companyKey(c) === company)
        : challans;
      return own.map((c) => ({
        ...c,
        amountMinor: String(c.amountMinor),
        allocations: allocations
          .filter((a) => a.challanId === c.id)
          .map((a) => ({
            month: a.month,
            amountMinor: String(a.amountMinor),
          })),
      }));
    });
  }

  async addChallan(tenant: TenantContext, dto: ChallanDto) {
    if (dto.entityId)
      await this.entities.assertUsableEntity(tenant, dto.entityId);
    const allocated = dto.allocations.reduce(
      (t, a) => t + BigInt(a.amountMinor),
      0n,
    );
    if (allocated > BigInt(dto.amountMinor))
      throw new BadRequestException(
        'More is set against months than was deposited',
      );
    if (
      new Set(dto.allocations.map((a) => a.month)).size !==
      dto.allocations.length
    )
      throw new BadRequestException('Each month once');
    const { allocations, amountMinor, ...challan } = dto;
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [row] = await tx
          .insert(prTdsChallan)
          .values({
            ...challan,
            amountMinor: BigInt(amountMinor),
            createdBy: tenant.userId,
          })
          .returning({ id: prTdsChallan.id });
        await tx.insert(prChallanAllocation).values(
          allocations.map((a) => ({
            challanId: row.id,
            month: a.month,
            amountMinor: BigInt(a.amountMinor),
            currency: dto.currency,
          })),
        );
        return row;
      }),
    );
  }

  removeChallan(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .delete(prTdsChallan)
        .where(eq(prTdsChallan.id, id))
        .returning({ id: prTdsChallan.id });
      assertFound(row, 'Challan');
      return { ok: true };
    });
  }

  async file(
    tenant: TenantContext,
    year: number,
    quarter: number,
    company = MAIN_COMPANY,
  ) {
    const { s, rule, slips, deposits, challans } =
      await this.tenantDb.withTenantDb(tenant, async (db) => {
        const s = await this.settings.read(db);
        const on = `${year}-${String(s.fyStartMonth).padStart(2, '0')}-28`;
        const { rules } = await this.rules.inForce(
          db,
          s.rulePack,
          on,
          s.ptState,
        );
        const slips = await db
          .select({ slip: prPayslip, run: prRun })
          .from(prPayslip)
          .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
          .where(and(inArray(prRun.status, ['approved', 'locked'])))
          .orderBy(prRun.approvedAt);
        return {
          s,
          rule: rules.tdsReturn,
          slips,
          deposits: await db.select().from(prChallanAllocation),
          challans: await db.select().from(prTdsChallan),
        };
      });
    if (!rule)
      throw new ConflictException(
        'Install the payroll rules first: tax return',
      );
    const employer = await this.companies.numbersOf(tenant, company);

    // A month's run counts in its month, so it matches the year-to-date tax. A later correction or settlement
    // counts when it was approved, so that a quarter already filed does not change.
    const counted: Array<(typeof slips)[number] & { month: string }> = [];
    // Every company's, for what someone earned elsewhere in the year before joining this one.
    for (const row of slips)
      counted.push({
        ...row,
        month:
          row.run.kind === 'regular'
            ? row.run.month
            : (await this.clock.today(tenant, row.run.approvedAt!)).slice(0, 7),
      });
    const months = quarterMonths(year, s.fyStartMonth, quarter);
    const ours = counted.filter((c) => companyKey(c.slip) === company);
    const inQuarter = ours.filter((c) => months.includes(c.month));
    const withheld = new Map<string, bigint>();
    for (const { slip, month } of inQuarter)
      withheld.set(month, (withheld.get(month) ?? 0n) + slip.tdsMinor);
    const deposited = new Map<string, bigint>();
    const under = new Set(
      challans.filter((c) => companyKey(c) === company).map((c) => c.id),
    );
    const paidIn = deposits.filter((d) => under.has(d.challanId));
    for (const d of paidIn)
      deposited.set(d.month, (deposited.get(d.month) ?? 0n) + d.amountMinor);
    const amount = (minor: bigint) => minorToDecimal(String(minor), INR);
    const off = unmatched(months, withheld, deposited);
    if (off.length)
      throw new ConflictException(
        `Deposits do not match the tax withheld: ${off
          .map(
            (o) =>
              `${o.month} withheld ${amount(o.withheld)}, deposited ${amount(o.deposited)}`,
          )
          .join('; ')}`,
      );
    if (!inQuarter.length)
      throw new ConflictException('Nothing was paid in that quarter');

    const year_ = quarter === LAST_QUARTER;
    const yearMonths = [1, 2, 3, 4].flatMap((q) =>
      quarterMonths(year, s.fyStartMonth, q),
    );
    const wholeYear = ours.filter((c) => yearMonths.includes(c.month));
    const elsewhere = counted.filter(
      (c) => yearMonths.includes(c.month) && companyKey(c.slip) !== company,
    );
    const everyone = year_ ? wholeYear : inQuarter;
    const ids = [...new Set(everyone.map((c) => c.slip.employeeId))];
    const pans = await this.identifiers.valuesOf(tenant, 'tax_id', ids);
    const names = new Map(
      everyone.map((c) => [c.slip.employeeId, c.slip.employeeName]),
    );
    const missing = ids.filter((id) => !pans.get(id));
    if (missing.length)
      throw new ConflictException(
        `Record the PAN of ${listed(missing.map((id) => names.get(id)!))}`,
      );

    const rows: string[][] = [
      ['Form', 'Section', 'Tax year', 'Quarter', 'TAN', 'Employer PAN'],
      [
        rule.form,
        rule.section,
        `${year}-${String((year + 1) % 100).padStart(2, '0')}`,
        String(quarter),
        employer.tan,
        employer.pan,
      ],
      [],
      ['Challan', 'BSR code', 'Deposited on', 'Month', 'Amount'],
      ...paidIn
        .filter((d) => months.includes(d.month))
        .map((d) => {
          const c = challans.find((x) => x.id === d.challanId)!;
          return [
            c.serial,
            c.bsrCode,
            c.depositedOn,
            d.month,
            amount(d.amountMinor),
          ];
        }),
      [],
      ['PAN', 'Name', 'Month', 'Taxable pay', 'Tax withheld'],
      ...inQuarter.map(({ slip, month }) => [
        pans.get(slip.employeeId)!,
        slip.employeeName,
        month,
        amount(slip.taxableMinor),
        amount(slip.tdsMinor),
      ]),
    ];
    if (year_)
      rows.push([], ...this.annual(wholeYear, elsewhere, pans, amount));
    return {
      rows,
      employees: new Set(inQuarter.map((c) => c.slip.employeeId)).size,
    };
  }

  /** Each person's year, with the deductions as last applied. */
  private annual(
    slips: Array<{ slip: typeof prPayslip.$inferSelect; month: string }>,
    elsewhere: Array<{
      slip: typeof prPayslip.$inferSelect;
      month: string;
    }>,
    pans: ReadonlyMap<string, string>,
    amount: (minor: bigint) => string,
  ) {
    const by = new Map<string, Array<typeof prPayslip.$inferSelect>>();
    for (const { slip } of slips)
      by.set(slip.employeeId, [...(by.get(slip.employeeId) ?? []), slip]);
    return [
      [
        'PAN',
        'Name',
        'Regime',
        'Taxable pay',
        'Tax withheld',
        'Earlier employer pay',
        'Earlier employer tax',
        'Deductions',
      ],
      ...[...by].map(([id, own]) => {
        const last = own.at(-1)!;
        const tax = (last.inputs as { tax?: SavedTax }).tax;
        const joined = slips
          .filter((x) => x.slip.employeeId === id)
          .map((x) => x.month)
          .sort()[0];
        const before = elsewhere.filter(
          (x) => x.slip.employeeId === id && x.month < joined,
        );
        const earlier = (pick: (s: typeof last) => bigint) =>
          before.reduce((t, x) => t + pick(x.slip), 0n);
        const sum = (pick: (s: typeof last) => bigint) =>
          own.reduce((t, s) => t + pick(s), 0n);
        return [
          pans.get(id)!,
          last.employeeName,
          tax?.regime ?? '',
          amount(sum((s) => s.taxableMinor)),
          amount(sum((s) => s.tdsMinor)),
          amount(
            BigInt(tax?.previousIncomeMinor ?? '0') +
              earlier((s) => s.taxableMinor),
          ),
          amount(
            BigInt(tax?.previousTdsMinor ?? '0') + earlier((s) => s.tdsMinor),
          ),
          Object.entries(tax?.parts ?? {})
            .map(([k, v]) => `${k}=${amount(BigInt(v))}`)
            .join(' '),
        ];
      }),
    ];
  }
}
