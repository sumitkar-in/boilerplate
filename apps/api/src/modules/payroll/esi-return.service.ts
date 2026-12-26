import { ConflictException, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { IdentifiersService, RosterService } from '../people';
import { companyKey, MAIN_COMPANY } from './domain/companies';
import { esiSheet, type EsiMember } from './domain/esi-return';
import { prPayslip, prRun } from './entities/payroll';

type Wages = { wageMinor: string; days: number };

const dmy = (iso: string) => iso.split('-').reverse().join('/');

/** A month's state insurance contributions, from every approved run of the month together. */
@Injectable()
export class EsiReturnService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly identifiers: IdentifiersService,
    private readonly roster: RosterService,
  ) {}

  async file(tenant: TenantContext, month: string, company = MAIN_COMPANY) {
    const all = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ slip: prPayslip })
        .from(prPayslip)
        .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
        .where(
          and(
            eq(prRun.month, month),
            inArray(prRun.status, ['approved', 'locked']),
          ),
        )
        .orderBy(asc(prRun.approvedAt)),
    );
    // A later run of the month works the whole month again, so its wages replace the earlier ones.
    const latest = new Map(
      all
        .filter((s) => companyKey(s.slip) === company)
        .map((s) => [s.slip.employeeId, s.slip]),
    );
    const wagesOf = (id: string) =>
      (latest.get(id)!.inputs as { esiWages?: Wages }).esiWages;
    const ids = [...latest.keys()].filter(wagesOf);
    if (!ids.length)
      throw new ConflictException(
        `No approved state insurance contributions for ${month}`,
      );
    const numbers = await this.identifiers.valuesOf(tenant, 'insurance', ids);
    const missing = ids.filter((id) => !numbers.get(id));
    if (missing.length) {
      const names = missing.map((id) => latest.get(id)!.employeeName);
      throw new ConflictException(
        `Record the ESIC insurance number of ${names.slice(0, 10).join(', ')}${names.length > 10 ? ` and ${names.length - 10} more` : ''}`,
      );
    }
    const employment = await this.roster.employment(tenant);
    const members: EsiMember[] = ids.map((id) => {
      const left = employment
        .get(id)
        ?.find((s) => s.leftOn?.startsWith(month))?.leftOn;
      return {
        ipNumber: numbers.get(id)!,
        name: latest.get(id)!.employeeName,
        days: wagesOf(id)!.days,
        wageMinor: BigInt(wagesOf(id)!.wageMinor),
        lastWorkingDay: left ? dmy(left) : undefined,
      };
    });
    members.sort((a, b) => a.ipNumber.localeCompare(b.ipNumber));
    return { content: esiSheet(members), rows: members.length };
  }
}
