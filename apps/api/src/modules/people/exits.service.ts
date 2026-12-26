import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { PeopleScope } from './branch-scope';
import { noticeShortfall } from './domain/notice';
import type { RecordExitDto } from './dto/exit.dto';
import { hrExit, hrExitClearance } from './entities/hr-exit';
import { PeopleSettingsService } from './people-settings.service';
import { ProfilesService } from './profiles.service';

type Exit = typeof hrExit.$inferSelect;

const LIST: ListQueryConfig = {
  fields: {
    createdAt: hrExit.createdAt,
    lastWorkingDay: hrExit.lastWorkingDay,
    status: hrExit.status,
    kind: hrExit.kind,
  },
  searchFields: ['reason'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

/** From a resignation to the day someone leaves: the decision, the clearances and what was said. */
@Injectable()
export class ExitsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: PeopleSettingsService,
    private readonly profiles: ProfilesService,
    private readonly employees: EmployeesService,
    private readonly scope: PeopleScope,
    private readonly clock: TenantClock,
  ) {}

  /** A notice given today, or one HR records for someone. */
  async record(tenant: TenantContext, dto: RecordExitDto) {
    const today = await this.clock.today(tenant);
    const profile = await this.profiles.findOne(tenant, dto.employeeId);
    if (profile.leavingDate)
      throw new ConflictException('A leaving date is already recorded');
    if (dto.lastWorkingDay <= profile.joiningDate)
      throw new BadRequestException('The last day must be after joining');
    const { noticeDays } = await this.settings.get(tenant);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(hrExit)
        .values({ ...dto, submittedOn: today, noticeDays })
        .returning(),
    );
    return this.shape(row);
  }

  async withdraw(tenant: TenantContext, employeeId: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(hrExit)
        .set({ status: 'withdrawn' })
        .where(
          and(eq(hrExit.employeeId, employeeId), eq(hrExit.status, 'pending')),
        )
        .returning(),
    );
    return this.shape(assertFound(row, 'Pending resignation'));
  }

  async mine(tenant: TenantContext, employeeId: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrExit)
        .where(eq(hrExit.employeeId, employeeId))
        .orderBy(desc(hrExit.createdAt)),
    );
    return rows.map((r) => this.shape(r, false));
  }

  private async visible(tenant: TenantContext) {
    const ids = await this.scope.employeeIds(tenant);
    return ids ? inArray(hrExit.employeeId, ids) : undefined;
  }

  async list(tenant: TenantContext, query: ListQueryDto) {
    const scope = await this.visible(tenant);
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, hrExit, query, LIST, scope ? [scope] : []),
    );
    const names = await this.employees.namesOf(
      tenant,
      page.rows.map((r) => r.employeeId),
    );
    return {
      ...page,
      rows: page.rows.map((r) => ({
        ...this.shape(r),
        employeeName: names.get(r.employeeId) ?? '',
      })),
    };
  }

  private async find(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(hrExit).where(eq(hrExit.id, id)),
    );
    const exit = assertFound(row, 'Exit');
    await this.scope.assertEmployee(tenant, exit.employeeId);
    return exit;
  }

  /** Records the leaving date on the profile, and opens the clearances. */
  async approve(tenant: TenantContext, id: string, lastWorkingDay: string) {
    const exit = await this.find(tenant, id);
    if (exit.status !== 'pending')
      throw new ConflictException(`This exit is ${exit.status}`);
    await this.profiles.update(tenant, exit.employeeId, {
      leavingDate: lastWorkingDay,
      leaveReason: exit.reason,
    });
    const { exitClearanceAreas } = await this.settings.get(tenant);
    const row = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [done] = await tx
          .update(hrExit)
          .set({
            status: 'approved',
            lastWorkingDay,
            decidedBy: tenant.userId,
            decidedAt: new Date(),
          })
          .where(eq(hrExit.id, id))
          .returning();
        if (exitClearanceAreas.length)
          await tx
            .insert(hrExitClearance)
            .values(exitClearanceAreas.map((area) => ({ exitId: id, area })))
            .onConflictDoNothing();
        return done;
      }),
    );
    return this.shape(row);
  }

  async reject(tenant: TenantContext, id: string) {
    await this.find(tenant, id);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(hrExit)
        .set({
          status: 'rejected',
          decidedBy: tenant.userId,
          decidedAt: new Date(),
        })
        .where(and(eq(hrExit.id, id), eq(hrExit.status, 'pending')))
        .returning(),
    );
    if (!row) throw new ConflictException('This exit is already decided');
    return this.shape(row);
  }

  async detail(tenant: TenantContext, id: string) {
    const exit = await this.find(tenant, id);
    const clearances = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrExitClearance)
        .where(eq(hrExitClearance.exitId, id))
        .orderBy(asc(hrExitClearance.area)),
    );
    return { ...this.shape(exit), clearances };
  }

  async clear(
    tenant: TenantContext,
    id: string,
    clearanceId: string,
    note: string,
  ) {
    await this.find(tenant, id);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(hrExitClearance)
        .set({ note, clearedBy: tenant.userId, clearedAt: new Date() })
        .where(
          and(
            eq(hrExitClearance.id, clearanceId),
            eq(hrExitClearance.exitId, id),
          ),
        )
        .returning(),
    );
    return assertFound(row, 'Clearance');
  }

  async interview(tenant: TenantContext, id: string, notes: string) {
    await this.find(tenant, id);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(hrExit)
        .set({ interview: notes })
        .where(eq(hrExit.id, id))
        .returning(),
    );
    return this.shape(row);
  }

  /** How many left, by month of the last day and by kind. Only approved exits count. */
  async summary(tenant: TenantContext) {
    const scope = await this.visible(tenant);
    const month = sql<string>`to_char(${hrExit.lastWorkingDay}, 'YYYY-MM')`;
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ month, kind: hrExit.kind, exits: count() })
        .from(hrExit)
        .where(and(eq(hrExit.status, 'approved'), scope))
        .groupBy(month, hrExit.kind)
        .orderBy(desc(month)),
    );
  }

  /** The kind of someone's approved exit ending on that day, for payroll's settlement. */
  async kindOf(tenant: TenantContext, employeeId: string, leftOn: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ kind: hrExit.kind })
        .from(hrExit)
        .where(
          and(
            eq(hrExit.employeeId, employeeId),
            eq(hrExit.lastWorkingDay, leftOn),
            eq(hrExit.status, 'approved'),
          ),
        ),
    );
    return row?.kind;
  }

  /** The interview is HR's, never shown back to the leaver. */
  private shape(row: Exit, forHr = true) {
    return {
      ...row,
      interview: forHr ? row.interview : null,
      shortfallDays: noticeShortfall(
        row.submittedOn,
        row.lastWorkingDay,
        row.noticeDays,
      ),
    };
  }
}
