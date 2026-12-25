import { Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, gte, inArray, lte } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { LegalEntitiesService } from '../../core/org';
import { companyKey } from './domain/companies';
import { quarterMonths } from './domain/tds-return';
import { prPayslip, prRun, prRunLine } from './entities/payroll';
import { PayrollSettingsService } from './payroll-settings.service';
import { PerquisitesService } from './perquisites.service';
import type { StatementPrint } from './prints/statement.print';

/** One person's pay, benefits, deductions and tax for a tax year, from approved runs. */
@Injectable()
export class StatementService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly clock: TenantClock,
    private readonly settings: PayrollSettingsService,
    private readonly perquisites: PerquisitesService,
    private readonly entities: LegalEntitiesService,
  ) {}

  /** The companies that paid someone in a tax year, for choosing whose statement to print. */
  async companiesOf(tenant: TenantContext, employeeId: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .selectDistinct({ entityId: prPayslip.entityId })
        .from(prPayslip)
        .where(eq(prPayslip.employeeId, employeeId)),
    );
    const names = new Map(
      (await this.entities.all(tenant)).map((e) => [e.id, e.name]),
    );
    return rows.map((r) => ({
      id: companyKey(r),
      name: (r.entityId && names.get(r.entityId)) || null,
    }));
  }

  async of(
    tenant: TenantContext,
    employeeId: string,
    asked?: number,
    company?: string,
  ): Promise<StatementPrint & { entityId: string | null }> {
    const today = await this.clock.today(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const { fyStartMonth } = await this.settings.read(db);
      const year =
        asked ??
        Number(today.slice(0, 4)) -
          (Number(today.slice(5, 7)) < fyStartMonth ? 1 : 0);
      const months = [1, 2, 3, 4].flatMap((q) =>
        quarterMonths(year, fyStartMonth, q),
      );
      const [from, to] = [months[0], months.at(-1)!];
      const all = await db
        .select({ slip: prPayslip, run: prRun })
        .from(prPayslip)
        .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
        .where(
          and(
            eq(prPayslip.employeeId, employeeId),
            gte(prRun.month, from),
            lte(prRun.month, to),
            inArray(prRun.status, ['approved', 'locked']),
          ),
        )
        .orderBy(asc(prRun.month), asc(prRun.approvedAt));
      // One statement per company: the one asked for, else the one that paid last.
      const latest = all.at(-1);
      const wanted = company ?? (latest ? companyKey(latest.slip) : undefined);
      const slips = all.filter((s) => companyKey(s.slip) === wanted);
      if (!slips.length)
        throw new NotFoundException('Nothing was paid in that tax year');
      const lines = await db
        .select()
        .from(prRunLine)
        .where(
          inArray(
            prRunLine.payslipId,
            slips.map((s) => s.slip.id),
          ),
        );
      const totals = new Map<
        string,
        { name: string; kind: string; minor: bigint }
      >();
      for (const l of lines) {
        const held = totals.get(l.componentCode);
        totals.set(l.componentCode, {
          name: l.componentName,
          kind: l.kind,
          minor: (held?.minor ?? 0n) + l.amountMinor,
        });
      }
      const last = slips.at(-1)!;
      const tax = (
        last.slip.inputs as {
          tax?: { regime: string | null; parts?: Record<string, string> };
        }
      ).tax;
      // A benefit belongs to the company that paid that month; one no company paid goes with the latest.
      const mine = new Set(slips.map((s) => s.run.month));
      const paidBy = new Set(all.map((s) => s.run.month));
      const isLatest = wanted === companyKey(all.at(-1)!.slip);
      const benefits = (
        await this.perquisites.between(db, employeeId, from, to)
      ).filter((b) => mine.has(b.month) || (isLatest && !paidBy.has(b.month)));
      const sum = (pick: (s: typeof last.slip) => bigint) =>
        String(slips.reduce((t, s) => t + pick(s.slip), 0n));
      return {
        year,
        entityId: last.slip.entityId,
        currency: last.run.currency,
        employeeName: last.slip.employeeName,
        employeeCode: last.slip.employeeCode,
        regime: tax?.regime ?? null,
        lines: [...totals.values()].map(({ minor, ...l }) => ({
          ...l,
          amountMinor: String(minor),
        })),
        perquisites: benefits.map((b) => ({
          month: b.month,
          kind: b.kind,
          valueMinor: String(b.valueMinor),
          recoveredMinor: String(b.recoveredMinor),
          taxableMinor: String(b.valueMinor - b.recoveredMinor),
        })),
        deductions: Object.entries(tax?.parts ?? {}).map(([name, minor]) => ({
          name,
          amountMinor: minor,
        })),
        taxableMinor: sum((s) => s.taxableMinor),
        tdsMinor: sum((s) => s.tdsMinor),
      };
    });
  }
}
