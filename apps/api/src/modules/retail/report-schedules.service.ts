import { Injectable } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import { PdfService } from '../../core/pdf';
import { hasPermission } from '../../core/rbac/permissions';
import { MembershipsService } from '../../core/tenants/memberships.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { TenantRolesService } from '../../core/tenants/tenant-roles.service';
import { UsersService } from '../../core/users/users.service';
import { NotificationsService } from '../notifications/notifications.service';
import { previousPeriod } from './domain/report-schedule';
import type { ScheduleReportDto } from './dto/report.dto';
import { retailReportSchedule, retailSavedReport } from './entities/report';
import { reportFile } from './prints/report.print';
import { ReportTablesService } from './report-tables.service';

type Tenant = Pick<TenantContext, 'tenantId' | 'tenantSlug' | 'schemaName'>;
type Schedule = typeof retailReportSchedule.$inferSelect;

/**
 * A saved report mailed to whoever asked for it, after each day, week or month. It is built with that
 * person's rights and branches as they are on the day, so losing access also stops the mail.
 */
@Injectable()
export class ReportSchedulesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly tables: ReportTablesService,
    private readonly pdf: PdfService,
    private readonly users: UsersService,
    private readonly memberships: MembershipsService,
    private readonly roles: TenantRolesService,
    private readonly features: FeatureFlagsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** The caller's own schedules. */
  list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          id: retailReportSchedule.id,
          reportId: retailReportSchedule.reportId,
          reportName: retailSavedReport.name,
          frequency: retailReportSchedule.frequency,
          format: retailReportSchedule.format,
          lastError: retailReportSchedule.lastError,
        })
        .from(retailReportSchedule)
        .innerJoin(
          retailSavedReport,
          eq(retailSavedReport.id, retailReportSchedule.reportId),
        )
        .where(eq(retailReportSchedule.userId, tenant.userId))
        .orderBy(asc(retailSavedReport.name)),
    );
  }

  /** One schedule per person and report: asking again changes it. */
  async save(tenant: TenantContext, dto: ScheduleReportDto) {
    this.notifications.assertEnabled(tenant);
    const change = { frequency: dto.frequency, format: dto.format };
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [report] = await db
        .select({ id: retailSavedReport.id })
        .from(retailSavedReport)
        .where(eq(retailSavedReport.id, dto.reportId));
      assertFound(report, 'Saved report');
      const [row] = await db
        .insert(retailReportSchedule)
        .values({ reportId: dto.reportId, userId: tenant.userId, ...change })
        .onConflictDoUpdate({
          target: [retailReportSchedule.reportId, retailReportSchedule.userId],
          set: { ...change, sentTo: null, lastError: null },
        })
        .returning();
      return row;
    });
  }

  async remove(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .delete(retailReportSchedule)
        .where(
          and(
            eq(retailReportSchedule.id, id),
            eq(retailReportSchedule.userId, tenant.userId),
          ),
        )
        .returning({ id: retailReportSchedule.id }),
    );
    assertFound(row, 'Schedule');
    return { ok: true as const };
  }

  /** Mails every report whose period has ended since it was last sent. Returns how many were queued. */
  async run(tenant: Tenant, today: string): Promise<number> {
    const due = await this.tenantDb.withTenantDb(
      tenant as TenantContext,
      (db) =>
        db
          .select({
            schedule: retailReportSchedule,
            definition: retailSavedReport.definition,
            name: retailSavedReport.name,
          })
          .from(retailReportSchedule)
          .innerJoin(
            retailSavedReport,
            eq(retailSavedReport.id, retailReportSchedule.reportId),
          ),
    );
    let sent = 0;
    for (const { schedule, definition, name } of due) {
      const period = previousPeriod(schedule.frequency, today);
      if (schedule.sentTo !== null && schedule.sentTo >= period.to) continue;
      try {
        const owner = await this.member(tenant, schedule.userId);
        if (!owner) {
          await this.mark(tenant, schedule, {
            lastError: 'You no longer have access to reports',
          });
          continue;
        }
        const q = { ...definition, ...period, format: schedule.format };
        const table = await this.tables.table(owner.context, q);
        const file = await reportFile(
          this.pdf,
          owner.context,
          table,
          q,
          this.tables.groupsOf(q),
        );
        await this.notifications.sendEmail(
          owner.context,
          owner.email,
          `${name}: ${period.from} to ${period.to}`,
          `Your ${schedule.frequency} report "${name}" is attached.`,
          [{ filename: file.name, content: file.content }],
        );
        await this.mark(tenant, schedule, {
          sentTo: period.to,
          lastError: null,
        });
        sent += 1;
      } catch (e) {
        // One broken report must not stop the others; its owner sees why.
        await this.mark(tenant, schedule, {
          lastError: (e instanceof Error ? e.message : 'Failed').slice(0, 300),
        });
      }
    }
    return sent;
  }

  private mark(
    tenant: Tenant,
    schedule: Schedule,
    set: Partial<Pick<Schedule, 'sentTo' | 'lastError'>>,
  ) {
    return this.tenantDb.withTenantDb(tenant as TenantContext, (db) =>
      db
        .update(retailReportSchedule)
        .set(set)
        .where(eq(retailReportSchedule.id, schedule.id)),
    );
  }

  /** The person as a request of theirs would see them now; nothing when they may not read reports. */
  private async member(tenant: Tenant, userId: string) {
    const user = await this.users.findById(userId);
    if (!user?.isActive) return undefined;
    const membership = await this.memberships.getMembership(
      tenant.tenantId,
      userId,
    );
    if (!user.isSuperAdmin && membership?.status !== 'active') return undefined;
    const roleKey = user.isSuperAdmin ? 'owner' : membership!.roleKey;
    const permissions = new Set(
      await this.roles.getRolePermissions(tenant.tenantId, roleKey),
    );
    if (!hasPermission(permissions, 'retail:reports:read')) return undefined;
    const context = {
      ...tenant,
      userId,
      roleKey,
      permissions,
      enabledFeatures: await this.features.getEnabledFeatureKeys(
        tenant.tenantId,
      ),
    } as TenantContext;
    return { context, email: user.email };
  }
}
