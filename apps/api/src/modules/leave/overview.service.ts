import { BadRequestException, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { ApprovalsService, permits } from '../../core/approvals';
import { LEAVE_SUBJECT } from './ledger';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { UserLinksService } from '../people';
import type { BalanceReportDto, CalendarQueryDto } from './dto/leave.dto';
import {
  leaveEntry,
  leaveHoliday,
  leaveRequest,
  leaveType,
} from './entities/leave';

// The most one calendar request may span: two months.
const MAX_CALENDAR_DAYS = 62;
const DAY_MS = 86_400_000;

/** Read-only views across people: who is away, and where balances stand. */
@Injectable()
export class LeaveOverviewService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly links: UserLinksService,
    private readonly approvals: ApprovalsService,
  ) {}

  /** Leave asked for or granted in a period: everyone's for administrators, the reporting line's otherwise. */
  async calendar(tenant: TenantContext, { from, to }: CalendarQueryDto) {
    const days = (Date.parse(to) - Date.parse(from)) / DAY_MS;
    if (days < 0 || days > MAX_CALENDAR_DAYS)
      throw new BadRequestException('Ask for at most two months at a time');
    const everyone = permits(tenant, 'leave:requests:read');
    const team = everyone
      ? undefined
      : await this.employees.reportIds(
          tenant,
          (await this.links.self(tenant)).id,
        );
    const { leave, holidays } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => ({
        leave:
          team && !team.length
            ? []
            : await db
                .select({
                  id: leaveRequest.id,
                  employeeId: leaveRequest.employeeId,
                  fromDate: leaveRequest.fromDate,
                  toDate: leaveRequest.toDate,
                  status: leaveRequest.status,
                })
                .from(leaveRequest)
                .where(
                  and(
                    inArray(leaveRequest.status, ['pending', 'approved']),
                    lte(leaveRequest.fromDate, to),
                    gte(leaveRequest.toDate, from),
                    team ? inArray(leaveRequest.employeeId, team) : undefined,
                  ),
                )
                .orderBy(asc(leaveRequest.fromDate)),
        holidays: await db
          .select()
          .from(leaveHoliday)
          .where(
            and(
              gte(leaveHoliday.holidayDate, from),
              lte(leaveHoliday.holidayDate, to),
            ),
          )
          .orderBy(asc(leaveHoliday.holidayDate)),
      }),
    );
    const names = await this.employees.namesOf(tenant, [
      ...new Set(leave.map((l) => l.employeeId)),
    ]);
    return {
      leave: leave.map((l) => ({
        ...l,
        employeeName: names.get(l.employeeId) ?? '',
      })),
      holidays,
    };
  }

  /**
   * Who else is away, or has asked to be, on a request's dates: colleagues in the same department or under the
   * same manager. Names and dates only, never the kind of leave. Answered for requests the caller may see.
   */
  async conflicts(tenant: TenantContext, ids: string[]) {
    const everyone = permits(tenant, 'leave:requests:read');
    const reports = everyone
      ? null
      : new Set(
          await this.employees.reportIds(
            tenant,
            (await this.links.self(tenant)).id,
          ),
        );
    const people = await this.employees.reportingLines(tenant);
    const person = new Map(people.map((p) => [p.id, p]));
    // Someone further up a chain sees the warning for what they were asked to decide.
    const assigned = await this.approvals.assignedToMe(
      tenant,
      LEAVE_SUBJECT,
      ids,
    );
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const asked = await db
        .select()
        .from(leaveRequest)
        .where(inArray(leaveRequest.id, ids));
      const result: Record<
        string,
        Array<{ name: string; fromDate: string; toDate: string }>
      > = {};
      for (const request of asked) {
        const own = person.get(request.employeeId);
        const mayAsk =
          !reports || assigned.has(request.id) || reports.has(own?.id ?? '');
        if (!own || !mayAsk) continue;
        const peers = people
          .filter(
            (p) =>
              p.id !== own.id &&
              ((own.departmentId && p.departmentId === own.departmentId) ||
                (own.managerId && p.managerId === own.managerId)),
          )
          .map((p) => p.id);
        if (!peers.length) continue;
        const away = await db
          .select({
            employeeId: leaveRequest.employeeId,
            fromDate: leaveRequest.fromDate,
            toDate: leaveRequest.toDate,
          })
          .from(leaveRequest)
          .where(
            and(
              inArray(leaveRequest.employeeId, peers),
              inArray(leaveRequest.status, ['pending', 'approved']),
              lte(leaveRequest.fromDate, request.toDate),
              gte(leaveRequest.toDate, request.fromDate),
            ),
          )
          .orderBy(asc(leaveRequest.fromDate));
        result[request.id] = away.map((a) => ({
          name: person.get(a.employeeId)?.name ?? '',
          fromDate: a.fromDate,
          toDate: a.toDate,
        }));
      }
      return result;
    });
  }

  /** One row per employee and type for a leave year, with the ledger split by what moved it. */
  async balanceReport(tenant: TenantContext, q: BalanceReportDto) {
    const of = (...kinds: string[]) =>
      sql<number>`coalesce(sum(${leaveEntry.units}) filter (where ${inArray(leaveEntry.kind, kinds as never)}), 0)::int`;
    const { rows, total } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => {
        const where = eq(leaveEntry.leaveYear, q.year);
        const rows = await db
          .select({
            employeeId: leaveEntry.employeeId,
            leaveType: leaveType.name,
            granted: of('allocation', 'accrual'),
            carried: of('carry_forward'),
            taken: of('taken', 'reversal'),
            encashed: of('encashment'),
            lapsed: of('expiry'),
            balance: sql<number>`sum(${leaveEntry.units})::int`,
          })
          .from(leaveEntry)
          .innerJoin(leaveType, eq(leaveType.id, leaveEntry.leaveTypeId))
          .where(where)
          .groupBy(leaveEntry.employeeId, leaveType.name)
          .orderBy(asc(leaveEntry.employeeId), asc(leaveType.name))
          .limit(q.limit ?? 50)
          .offset(q.offset ?? 0);
        const [{ total }] = await db
          .select({
            total: sql<number>`count(distinct (${leaveEntry.employeeId}, ${leaveEntry.leaveTypeId}))::int`,
          })
          .from(leaveEntry)
          .where(where);
        return { rows, total };
      },
    );
    const names = await this.employees.namesOf(tenant, [
      ...new Set(rows.map((r) => r.employeeId)),
    ]);
    return {
      rows: rows.map((r) => ({
        ...r,
        employeeName: names.get(r.employeeId) ?? '',
      })),
      total,
      limit: q.limit ?? 50,
      offset: q.offset ?? 0,
    };
  }
}
