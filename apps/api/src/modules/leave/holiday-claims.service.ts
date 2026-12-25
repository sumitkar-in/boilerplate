import {
  BadRequestException,
  ConflictException,
  Injectable,
  OnModuleInit,
} from '@nestjs/common';
import { and, asc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ApprovalsService } from '../../core/approvals';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { RosterService, UserLinksService } from '../people';
import { DayOffRegistry } from './day-off.registry';
import { leaveYearOf } from './domain/leave-days';
import { hrHolidayClaim } from './entities/holiday-claim';
import { leaveHoliday, leaveRequest } from './entities/leave';
import { HOLIDAY_SUBJECT } from './ledger';
import { PeriodLockRegistry } from './period-lock.registry';
import { LeaveSetupService } from './setup.service';

const LIVE = ['pending', 'approved'] as const;

/** Claiming optional holidays. An approved claim is a holiday for that person alone. */
@Injectable()
export class HolidayClaimsService implements OnModuleInit {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly links: UserLinksService,
    private readonly roster: RosterService,
    private readonly setup: LeaveSetupService,
    private readonly approvals: ApprovalsService,
    private readonly clock: TenantClock,
    private readonly periods: PeriodLockRegistry,
    private readonly daysOff: DayOffRegistry,
  ) {}

  onModuleInit() {
    this.daysOff.register('leave', async (db, employeeId, from, to) => {
      const rows = await db
        .select({ date: hrHolidayClaim.holidayDate })
        .from(hrHolidayClaim)
        .where(
          and(
            eq(hrHolidayClaim.employeeId, employeeId),
            eq(hrHolidayClaim.status, 'approved'),
            gte(hrHolidayClaim.holidayDate, from),
            lte(hrHolidayClaim.holidayDate, to),
          ),
        );
      return new Map(rows.map((r) => [r.date, true]));
    });
  }

  /** This leave year's optional holidays open to the caller, their claims and what is left of the quota. */
  async mine(tenant: TenantContext) {
    const me = await this.links.self(tenant);
    const branch = await this.roster.branchOf(tenant, me.id);
    const today = await this.clock.today(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const settings = await this.setup.readSettings(db);
      const year = leaveYearOf(today, settings.yearStartMonth);
      const holidays = await db
        .select()
        .from(leaveHoliday)
        .where(
          and(
            eq(leaveHoliday.isOptional, true),
            gte(leaveHoliday.holidayDate, today),
          ),
        )
        .orderBy(asc(leaveHoliday.holidayDate));
      const claims = await db
        .select()
        .from(hrHolidayClaim)
        .where(
          and(
            eq(hrHolidayClaim.employeeId, me.id),
            // Claims for coming years count against those years, and show too.
            gte(hrHolidayClaim.leaveYear, year),
          ),
        )
        .orderBy(asc(hrHolidayClaim.holidayDate));
      const live = claims.filter(isLive);
      return {
        quota: settings.optionalHolidayQuota,
        used: live.filter((c) => c.leaveYear === year).length,
        claims,
        open: holidays.filter(
          (h) =>
            (!h.branchId || h.branchId === branch) &&
            !live.some((c) => c.holidayDate === h.holidayDate),
        ),
      };
    });
  }

  async claim(tenant: TenantContext, holidayId: string) {
    const me = await this.links.self(tenant);
    const branch = await this.roster.branchOf(tenant, me.id);
    const today = await this.clock.today(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        // One claim at a time per person, so two cannot both fit under the quota.
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(${`${tenant.schemaName}:holiday:${me.id}`}))`,
        );
        const [holiday] = await tx
          .select()
          .from(leaveHoliday)
          .where(eq(leaveHoliday.id, holidayId));
        assertFound(holiday, 'Holiday');
        if (!holiday.isOptional)
          throw new BadRequestException('Everyone has that holiday already');
        if (holiday.branchId && holiday.branchId !== branch)
          throw new BadRequestException('That holiday is for another branch');
        if (holiday.holidayDate < today)
          throw new BadRequestException('Claim a holiday before it passes');
        await this.periods.assertOpen(
          tx,
          tenant,
          holiday.holidayDate,
          holiday.holidayDate,
          me.id,
        );
        await this.assertNoLeave(tx, me.id, holiday.holidayDate);
        const settings = await this.setup.readSettings(tx);
        const year = leaveYearOf(holiday.holidayDate, settings.yearStartMonth);
        const used = await this.countLive(tx, me.id, year);
        if (used >= settings.optionalHolidayQuota)
          throw new ConflictException(
            `All ${settings.optionalHolidayQuota} optional holidays of the year are taken`,
          );
        // The unique index refuses a second live claim for the same date.
        const [row] = await tx
          .insert(hrHolidayClaim)
          .values({
            employeeId: me.id,
            holidayId,
            holidayDate: holiday.holidayDate,
            name: holiday.name,
            leaveYear: year,
          })
          .returning();
        const [subjectUserId] = await this.links.userIdsFor(tx, [me.id]);
        await this.approvals.submit(tx, tenant, {
          subject: HOLIDAY_SUBJECT,
          subjectId: row.id,
          title: `${me.name}: ${row.name}, ${row.holidayDate}`,
          subjectEmployeeId: me.id,
          subjectUserId,
          context: { departmentId: me.departmentId },
          overridePermission: 'leave:requests:approve',
        });
        return row;
      }),
    );
  }

  /** Gives back a claim for a day that has not come yet. */
  async withdraw(tenant: TenantContext, id: string) {
    const me = await this.links.self(tenant);
    const today = await this.clock.today(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [claim] = await tx
          .select()
          .from(hrHolidayClaim)
          .where(
            and(
              eq(hrHolidayClaim.id, id),
              eq(hrHolidayClaim.employeeId, me.id),
            ),
          )
          .for('update');
        assertFound(claim, 'Claim');
        if (!isLive(claim) || claim.holidayDate <= today)
          throw new ConflictException('This claim can no longer be withdrawn');
        await this.periods.assertOpen(
          tx,
          tenant,
          claim.holidayDate,
          claim.holidayDate,
          me.id,
        );
        // Leave applied over an approved claim was not charged for the day.
        await this.assertNoLeave(tx, me.id, claim.holidayDate);
        const [row] = await tx
          .update(hrHolidayClaim)
          .set({ status: 'withdrawn' })
          .where(eq(hrHolidayClaim.id, id))
          .returning();
        await this.approvals.withdraw(tx, tenant, HOLIDAY_SUBJECT, id);
        return row;
      }),
    );
  }

  private async assertNoLeave(
    db: NodePgDatabase,
    employeeId: string,
    date: string,
  ) {
    const [clash] = await db
      .select({ id: leaveRequest.id })
      .from(leaveRequest)
      .where(
        and(
          eq(leaveRequest.employeeId, employeeId),
          inArray(leaveRequest.status, [...LIVE]),
          lte(leaveRequest.fromDate, date),
          gte(leaveRequest.toDate, date),
        ),
      )
      .limit(1);
    if (clash)
      throw new ConflictException(
        'You have leave on that day. Cancel it first',
      );
  }

  private countLive(db: NodePgDatabase, employeeId: string, year: number) {
    return db.$count(
      hrHolidayClaim,
      and(
        eq(hrHolidayClaim.employeeId, employeeId),
        eq(hrHolidayClaim.leaveYear, year),
        inArray(hrHolidayClaim.status, [...LIVE]),
      ),
    );
  }
}

const isLive = (c: { status: string }) =>
  (LIVE as readonly string[]).includes(c.status);
