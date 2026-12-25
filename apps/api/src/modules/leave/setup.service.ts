import { Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { LEAVE_TYPE_PRESETS } from '@boilerplate/contracts';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type {
  HolidayDto,
  LeaveSettingsDto,
  LeaveTypeDto,
  UpdateLeaveTypeDto,
} from './dto/leave.dto';
import { leaveHoliday, leaveSettings, leaveType } from './entities/leave';

/** The calendar and policy that requests are judged by. */
@Injectable()
export class LeaveSetupService {
  constructor(private readonly tenantDb: TenantDbService) {}

  /** The one settings row, created on first use so its defaults come from the table. */
  async readSettings(db: NodePgDatabase) {
    await db.insert(leaveSettings).values({}).onConflictDoNothing();
    const [row] = await db.select().from(leaveSettings);
    return {
      weeklyOff: row.weeklyOff,
      yearStartMonth: row.yearStartMonth,
      dayMinutes: row.dayMinutes,
      optionalHolidayQuota: row.optionalHolidayQuota,
    };
  }

  settings(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) => this.readSettings(db));
  }

  updateSettings(tenant: TenantContext, dto: LeaveSettingsDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.readSettings(db);
      await db
        .update(leaveSettings)
        .set({ ...dto, updatedAt: new Date() })
        .where(eq(leaveSettings.id, true));
      return this.readSettings(db);
    });
  }

  holidays(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(leaveHoliday).orderBy(asc(leaveHoliday.holidayDate)),
    );
  }

  async addHoliday(tenant: TenantContext, dto: HolidayDto) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.insert(leaveHoliday).values(dto).returning(),
    );
    return row;
  }

  async removeHoliday(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.delete(leaveHoliday).where(eq(leaveHoliday.id, id)).returning(),
    );
    assertFound(row, 'Holiday');
    return { ok: true };
  }

  types(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(leaveType).orderBy(asc(leaveType.name)),
    );
  }

  /** Adds the preset types that are not there yet. */
  seedTypes(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const added = await db
        .insert(leaveType)
        .values(LEAVE_TYPE_PRESETS.map((p) => ({ ...p })))
        .onConflictDoNothing()
        .returning({ id: leaveType.id });
      return { added: added.length };
    });
  }

  async addType(tenant: TenantContext, dto: LeaveTypeDto) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.insert(leaveType).values(dto).returning(),
    );
    return row;
  }

  async updateType(tenant: TenantContext, id: string, dto: UpdateLeaveTypeDto) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.update(leaveType).set(dto).where(eq(leaveType.id, id)).returning(),
    );
    return assertFound(row, 'Leave type');
  }
}
