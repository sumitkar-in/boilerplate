import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { CORE_DB, type CoreDb } from '../../core/database/database.providers';
import {
  tenantMemberships,
  users,
} from '../../core/database/schema/core-schema';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { NotificationsService } from '../notifications';
import { UserLinksService } from '../people';
import { prPayslip, prPayslipNotice } from './entities/payroll';

/** Tells the people paid by an approved run that their payslip is there. The message carries no amounts. */
@Injectable()
export class PayslipNoticeService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly notifications: NotificationsService,
    private readonly links: UserLinksService,
    @Inject(CORE_DB) private readonly db: CoreDb,
  ) {}

  /** Safe to run again: each payslip is claimed before its message is sent. */
  async send(tenant: TenantContext, runId: string, month: string) {
    const slips = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: prPayslip.id, employeeId: prPayslip.employeeId })
        .from(prPayslip)
        .where(eq(prPayslip.runId, runId)),
    );
    let sent = 0;
    for (const slip of slips) {
      const [userId] = await this.tenantDb.withTenantDb(tenant, (db) =>
        this.links.userIdsFor(db, [slip.employeeId]),
      );
      const email = userId && (await this.emailOf(tenant.tenantId, userId));
      if (!email || !(await this.claim(tenant, slip.id))) continue;
      try {
        await this.notifications.sendEmail(
          tenant,
          email,
          `Your payslip for ${month}`,
          `Your payslip for ${month} is ready. Sign in to see and download it.`,
        );
        sent += 1;
      } catch (error) {
        await this.tenantDb.withTenantDb(tenant, (db) =>
          db
            .delete(prPayslipNotice)
            .where(eq(prPayslipNotice.payslipId, slip.id)),
        );
        throw error;
      }
    }
    return { sent };
  }

  private async claim(tenant: TenantContext, payslipId: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(prPayslipNotice)
        .values({ payslipId })
        .onConflictDoNothing()
        .returning(),
    );
    return rows.length > 0;
  }

  private async emailOf(tenantId: string, userId: string) {
    const [person] = await this.db
      .select({ email: users.email })
      .from(users)
      .innerJoin(tenantMemberships, eq(tenantMemberships.userId, users.id))
      .where(
        and(
          eq(users.id, userId),
          eq(tenantMemberships.tenantId, tenantId),
          eq(tenantMemberships.status, 'active'),
        ),
      );
    return person?.email;
  }
}
