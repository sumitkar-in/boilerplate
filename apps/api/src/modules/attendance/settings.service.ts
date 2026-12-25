import { Injectable } from '@nestjs/common';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { AttendanceSettingsDto } from './dto/attendance.dto';
import { hrAttendanceSettings } from './entities/attendance';

@Injectable()
export class AttendanceSettingsService {
  constructor(private readonly tenantDb: TenantDbService) {}

  get(tenant: Pick<TenantContext, 'schemaName'>) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await db.insert(hrAttendanceSettings).values({}).onConflictDoNothing();
      const [row] = await db.select().from(hrAttendanceSettings);
      return row;
    });
  }

  async update(tenant: TenantContext, dto: AttendanceSettingsDto) {
    await this.get(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .update(hrAttendanceSettings)
        .set({ ...dto, updatedAt: new Date() })
        .returning();
      return row;
    });
  }
}
