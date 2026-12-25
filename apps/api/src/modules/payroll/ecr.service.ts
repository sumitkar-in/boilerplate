import { ConflictException, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { IdentifiersService } from '../people';
import { companyKey, MAIN_COMPANY } from './domain/companies';
import { ecrLines, type EcrMember } from './domain/ecr';
import { prComponent, prPayslip, prRun, prRunLine } from './entities/payroll';

type Wages = { epfMinor: string; epsMinor: string; edliMinor: string };

const PARTS = {
  pf_employee: 'employeeMinor',
  eps_employer: 'pensionMinor',
  pf_employer: 'employerMinor',
} as const;

/** The month's provident fund return, from every approved run of the month together. */
@Injectable()
export class EcrService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly identifiers: IdentifiersService,
  ) {}

  async file(tenant: TenantContext, month: string, company = MAIN_COMPANY) {
    const { slips, lines } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => {
        const all = await db
          .select({ slip: prPayslip, approvedAt: prRun.approvedAt })
          .from(prPayslip)
          .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
          .where(
            and(
              eq(prRun.month, month),
              inArray(prRun.status, ['approved', 'locked']),
            ),
          )
          .orderBy(asc(prRun.approvedAt));
        // Each company files its own return.
        const slips = all.filter((s) => companyKey(s.slip) === company);
        const lines = slips.length
          ? await db
              .select({ line: prRunLine, statutory: prComponent.statutory })
              .from(prRunLine)
              .leftJoin(
                prComponent,
                eq(prComponent.code, prRunLine.componentCode),
              )
              .where(
                inArray(
                  prRunLine.payslipId,
                  slips.map((s) => s.slip.id),
                ),
              )
          : [];
        return { slips, lines };
      },
    );

    const employeeOf = new Map(
      slips.map((s) => [s.slip.id, s.slip.employeeId]),
    );
    const paid = new Map<string, Record<string, bigint>>();
    // The month's regular pay: one-off payments such as gratuity are not wages of the month.
    const gross = new Map<string, bigint>();
    for (const { line, statutory } of lines) {
      const id = employeeOf.get(line.payslipId)!;
      if (line.source === 'component' && line.kind === 'earning')
        gross.set(id, (gross.get(id) ?? 0n) + line.amountMinor);
      const part = PARTS[statutory as keyof typeof PARTS];
      if (!part) continue;
      const sums = paid.get(id) ?? {};
      sums[part] = (sums[part] ?? 0n) + line.amountMinor;
      paid.set(id, sums);
    }
    // A later run of the month works the whole month again, so its wages replace the earlier ones; its
    // amounts are only the difference.
    const latest = new Map(slips.map((s) => [s.slip.employeeId, s.slip]));
    const wagesOf = (id: string) =>
      (latest.get(id)!.inputs as { pfWages?: Wages }).pfWages;
    // A member with nothing paid in the month is still reported, with the days that had no wage.
    const ids = [...latest.keys()].filter(
      (id) => wagesOf(id) || paid.get(id)?.employeeMinor,
    );
    const uans = await this.identifiers.valuesOf(tenant, 'uan', ids);

    const members: EcrMember[] = [];
    const noUan: string[] = [];
    const noWages: string[] = [];
    for (const id of ids) {
      const slip = latest.get(id)!;
      const sums = paid.get(id) ?? {};
      const wages = wagesOf(id);
      const uan = uans.get(id);
      if (!wages) noWages.push(slip.employeeName);
      else if (!uan) noUan.push(slip.employeeName);
      else
        members.push({
          uan,
          name: slip.employeeName,
          grossMinor: gross.get(id) ?? 0n,
          epfWageMinor: BigInt(wages.epfMinor),
          epsWageMinor: BigInt(wages.epsMinor),
          edliWageMinor: BigInt(wages.edliMinor),
          employeeMinor: sums.employeeMinor ?? 0n,
          pensionMinor: sums.pensionMinor ?? 0n,
          employerMinor: sums.employerMinor ?? 0n,
          ncpDays: slip.unpaidDays,
        });
    }
    const named = (who: string[]) =>
      `${who.slice(0, 10).join(', ')}${who.length > 10 ? ` and ${who.length - 10} more` : ''}`;
    if (noUan.length)
      throw new ConflictException(`Record the UAN of ${named(noUan)}`);
    if (noWages.length)
      throw new ConflictException(
        `${named(noWages)}: paid before the return's wages were kept, so this month cannot be filed from here`,
      );
    if (!members.length)
      throw new ConflictException(
        `No approved provident fund contributions for ${month}`,
      );
    try {
      return {
        content: ecrLines(members.sort((a, b) => a.uan.localeCompare(b.uan))),
        rows: members.length,
      };
    } catch (e) {
      throw new ConflictException((e as Error).message);
    }
  }
}
