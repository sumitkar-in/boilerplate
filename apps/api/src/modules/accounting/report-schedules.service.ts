import { Injectable, Logger } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { toCsv } from '../../core/common/csv';
import {
  previousPeriod,
  type ReportFrequency,
} from '../../core/common/report-period';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { PdfService } from '../../core/pdf';
import { hasPermission } from '../../core/rbac/permissions';
import { MemberAccessService } from '../../core/tenants/member-access.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { NotificationsService } from '../notifications';
import {
  SCHEDULABLE_REPORTS,
  type ReportScheduleDto,
  type SchedulableReport,
} from './dto/report-schedule.dto';
import { tableRows } from './domain/export-table';
import { toXlsx } from './domain/xlsx';
import { acReportSchedule } from './entities/report-schedule';
import type { AccountingExportFormat } from './jobs/accounting-csv.types';
import { toPdf } from './prints/export.print';
import { ReportExportService } from './report-export.service';

type Schedule = typeof acReportSchedule.$inferSelect;
const BOM = '\uFEFF';

/**
 * A report mailed to the person who asked for it, after each day, week or month. It is built with their
 * rights as they are on the day, so losing access also stops the mail.
 */
@Injectable()
export class ReportSchedulesService {
  private readonly logger = new Logger(ReportSchedulesService.name);

  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly reports: ReportExportService,
    private readonly pdf: PdfService,
    private readonly members: MemberAccessService,
    private readonly notifications: NotificationsService,
  ) {}

  list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(acReportSchedule)
        .where(eq(acReportSchedule.userId, tenant.userId))
        .orderBy(asc(acReportSchedule.resource)),
    );
  }

  /** One per person and report: asking again changes it. */
  async save(tenant: TenantContext, dto: ReportScheduleDto) {
    this.notifications.assertEnabled(tenant);
    const change = { frequency: dto.frequency, format: dto.format };
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(acReportSchedule)
        .values({ userId: tenant.userId, resource: dto.resource, ...change })
        .onConflictDoUpdate({
          target: [acReportSchedule.userId, acReportSchedule.resource],
          set: { ...change, sentTo: null, lastError: null },
        })
        .returning(),
    );
    return row;
  }

  async remove(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .delete(acReportSchedule)
        .where(
          and(
            eq(acReportSchedule.id, id),
            eq(acReportSchedule.userId, tenant.userId),
          ),
        )
        .returning({ id: acReportSchedule.id }),
    );
    return assertFound(row, 'Schedule');
  }

  /** Mails every schedule whose last finished period has not been sent. */
  async run(tenant: TenantContext, today: string): Promise<number> {
    const all = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(acReportSchedule),
    );
    let sent = 0;
    for (const s of all) {
      const period = previousPeriod(s.frequency as ReportFrequency, today);
      if (s.sentTo === period.to) continue;
      try {
        if (await this.send(tenant, s, period)) sent += 1;
      } catch (e) {
        this.logger.error(
          `Report schedule ${s.id} failed: ${e instanceof Error ? e.name : 'unknown'}`,
        );
        await this.mark(tenant, s.id, {
          lastError: 'It could not be sent; see the server log',
        });
      }
    }
    return sent;
  }

  private async send(
    tenant: TenantContext,
    s: Schedule,
    period: { from: string; to: string },
  ) {
    const member = await this.members.resolve(tenant.tenantId, s.userId);
    if (
      !member ||
      !hasPermission(member.permissions, 'accounting:reports:read')
    ) {
      await this.mark(tenant, s.id, {
        lastError: 'You may no longer read reports',
      });
      return false;
    }
    const resource = s.resource as SchedulableReport;
    const table = await this.reports.table(
      { ...tenant, userId: s.userId, permissions: member.permissions },
      resource,
      SCHEDULABLE_REPORTS[resource] === 'range' ? period : { asOf: period.to },
    );
    const format = s.format as AccountingExportFormat;
    const content = {
      csv: () => Buffer.from(`${BOM}${toCsv(tableRows(table))}`, 'utf8'),
      xlsx: () => toXlsx(table),
      pdf: () => this.pdf.render(tenant, toPdf(table)),
    }[format];
    await this.notifications.sendEmail(
      tenant,
      member.email,
      `${table.title}: ${period.from} to ${period.to}`,
      'The report is attached.',
      [
        {
          filename: `${resource}-${period.to}.${format}`,
          content: await content(),
        },
      ],
    );
    await this.mark(tenant, s.id, { sentTo: period.to, lastError: null });
    return true;
  }

  private mark(
    tenant: TenantContext,
    id: string,
    patch: { sentTo?: string; lastError: string | null },
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.update(acReportSchedule).set(patch).where(eq(acReportSchedule.id, id)),
    );
  }
}
