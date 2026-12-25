import { EmployeesService } from '../employees';
import { Injectable } from '@nestjs/common';
import { and, count, eq, gte, isNotNull, lte, sql } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { UsersService } from '../../core/users/users.service';
import { inBranches } from './branch';
import { retailRegisterSession } from './entities/register';
import { retailBill, retailReturn } from './entities/retail';

type Row = {
  userId: string;
  bills: number;
  salesMinor: bigint;
  returns: number;
  returnedMinor: bigint;
  differenceMinor: bigint;
};

/** Sales by who billed, returns by who handled them, and the short or over of the shifts they closed. */
@Injectable()
export class CashiersService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly users: UsersService,
    private readonly employees: EmployeesService,
  ) {}

  async report(tenant: TenantContext, from: string, to: string) {
    const scope = await this.access.scope(tenant);
    const rows = new Map<string, Row>();
    const row = (id: string | null) => {
      const userId = id ?? '00000000-0000-0000-0000-000000000000';
      let r = rows.get(userId);
      if (!r) {
        r = {
          userId,
          bills: 0,
          salesMinor: 0n,
          returns: 0,
          returnedMinor: 0n,
          differenceMinor: 0n,
        };
        rows.set(userId, r);
      }
      return r;
    };
    const total = (column: Parameters<typeof count>[0]) =>
      sql<string>`coalesce(sum(${column}), 0)::text`;

    await this.tenantDb.withTenantDb(tenant, async (db) => {
      const sold = await db
        .select({
          user: retailBill.createdBy,
          n: count(),
          minor: total(retailBill.totalMinor),
        })
        .from(retailBill)
        .where(
          and(
            gte(retailBill.billDate, from),
            lte(retailBill.billDate, to),
            ...inBranches(retailBill.branchId, scope),
          ),
        )
        .groupBy(retailBill.createdBy);
      for (const s of sold) {
        const r = row(s.user);
        r.bills += Number(s.n);
        r.salesMinor += BigInt(s.minor);
      }
      const whole = await db
        .select({
          user: retailBill.returnedBy,
          n: count(),
          minor: total(retailBill.totalMinor),
        })
        .from(retailBill)
        .where(
          and(
            isNotNull(retailBill.returnedOn),
            gte(retailBill.returnedOn, from),
            lte(retailBill.returnedOn, to),
            ...inBranches(retailBill.branchId, scope),
          ),
        )
        .groupBy(retailBill.returnedBy);
      const partial = await db
        .select({
          user: retailReturn.createdBy,
          n: count(),
          minor: total(retailReturn.totalMinor),
        })
        .from(retailReturn)
        .innerJoin(retailBill, eq(retailBill.id, retailReturn.sourceId))
        .where(
          and(
            eq(retailReturn.kind, 'sale'),
            gte(retailReturn.returnDate, from),
            lte(retailReturn.returnDate, to),
            ...inBranches(retailBill.branchId, scope),
          ),
        )
        .groupBy(retailReturn.createdBy);
      for (const s of [...whole, ...partial]) {
        const r = row(s.user);
        r.returns += Number(s.n);
        r.returnedMinor += BigInt(s.minor);
      }
      const shifts = await db
        .select({
          user: retailRegisterSession.openedBy,
          minor: sql<string>`coalesce(sum(${retailRegisterSession.countedMinor} - ${retailRegisterSession.expectedMinor}), 0)::text`,
        })
        .from(retailRegisterSession)
        .where(
          and(
            isNotNull(retailRegisterSession.closedAt),
            sql`${retailRegisterSession.closedAt}::date between ${from} and ${to}`,
            ...inBranches(retailRegisterSession.branchId, scope),
          ),
        )
        .groupBy(retailRegisterSession.openedBy);
      for (const s of shifts) row(s.user).differenceMinor += BigInt(s.minor);
    });

    const names = await this.users.namesOf([...rows.keys()]);
    // A cashier is the employee with the same email, when the shop keeps employees here.
    const emails = tenant.enabledFeatures.has('employees')
      ? await this.users.emailsOf([...rows.keys()])
      : new Map<string, string>();
    const staff = await this.employees.namesByEmail(tenant, [
      ...emails.values(),
    ]);
    return [...rows.values()]
      .map((r) => ({
        ...r,
        name: names.get(r.userId) ?? 'System',
        employeeName: staff.get(emails.get(r.userId) ?? '') ?? null,
        salesMinor: r.salesMinor.toString(),
        returnedMinor: r.returnedMinor.toString(),
        differenceMinor: r.differenceMinor.toString(),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
}
