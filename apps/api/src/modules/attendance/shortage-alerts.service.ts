import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { NotificationsService } from '../notifications';
import { hrShortageAlert } from './entities/attendance';
import { ShiftRosterService } from './roster.service';
import { AttendanceSettingsService } from './settings.service';

const DAY_MS = 86_400_000;

/** Emails the chosen people once about each shift and day that has too few planned. */
@Injectable()
export class ShortageAlertsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: AttendanceSettingsService,
    private readonly roster: ShiftRosterService,
    private readonly notifications: NotificationsService,
  ) {}

  async run(tenant: TenantContext, today: string) {
    const { shortageAlertEmails: to, shortageAlertDays: days } =
      await this.settings.get(tenant);
    if (!to.length) return 0;
    const until = new Date(Date.parse(today) + (days - 1) * DAY_MS)
      .toISOString()
      .slice(0, 10);
    let sent = 0;
    for (const s of await this.roster.shortages(tenant, today, until)) {
      // Claimed first, so two sweeps cannot both send it.
      const [claimed] = await this.tenantDb.withTenantDb(tenant, (db) =>
        db
          .insert(hrShortageAlert)
          .values({ shiftId: s.shiftId, workDate: s.date })
          .onConflictDoNothing()
          .returning(),
      );
      if (!claimed) continue;
      try {
        for (const recipient of to)
          await this.notifications.sendEmail(
            tenant,
            recipient,
            `${s.shift} is short on ${s.date}`,
            `${s.planned} of the ${s.needed} people needed are planned for the ${s.shift} shift on ${s.date}.`,
          );
        sent += 1;
      } catch (e) {
        await this.tenantDb.withTenantDb(tenant, (db) =>
          db
            .delete(hrShortageAlert)
            .where(
              and(
                eq(hrShortageAlert.shiftId, s.shiftId),
                eq(hrShortageAlert.workDate, s.date),
              ),
            ),
        );
        throw e;
      }
    }
    return sent;
  }
}
