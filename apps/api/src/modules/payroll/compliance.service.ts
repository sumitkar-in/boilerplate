import { Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { NotificationsService } from '../notifications';
import { dueDate, DUE_LINES, type Due } from './domain/compliance-due';
import { addMonths } from './domain/months';
import {
  prComplianceReminder,
  prComponent,
  prPayslip,
  prRun,
  prRunLine,
} from './entities/payroll';
import { PayrollSettingsService } from './payroll-settings.service';
import { PayrollRulesService } from './rules.service';

const DAY_MS = 86_400_000;
const NAMES: Record<Due['code'], string> = {
  pf: 'Provident fund',
  esi: 'State insurance',
  tds: 'Tax deducted at source',
};

/** The statutory deposits that approved runs have made owed, and reminding people of them. */
@Injectable()
export class ComplianceService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: PayrollSettingsService,
    private readonly rules: PayrollRulesService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Deposits still to fall due. Whether one was made is not recorded here. */
  upcoming(tenant: TenantContext, today: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const s = await this.settings.read(db);
      const { rules } = await this.rules.inForce(
        db,
        s.rulePack,
        today,
        s.ptState,
      );
      const thisMonth = today.slice(0, 7);
      // A date can be up to two months after its month (March).
      const months = [-2, -1, 0].map((n) => addMonths(thisMonth, n));
      const lines = await db
        .selectDistinct({
          month: prRun.month,
          statutory: prComponent.statutory,
        })
        .from(prRunLine)
        .innerJoin(prPayslip, eq(prPayslip.id, prRunLine.payslipId))
        .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
        .innerJoin(prComponent, eq(prComponent.code, prRunLine.componentCode))
        .where(
          and(
            inArray(prRun.month, months),
            inArray(prRun.status, ['approved', 'locked']),
          ),
        );
      return months
        .flatMap((month) =>
          (rules.complianceDues?.dues ?? [])
            .filter((due) =>
              lines.some(
                (l) =>
                  l.month === month &&
                  DUE_LINES[due.code].test(l.statutory ?? ''),
              ),
            )
            .map((due) => ({
              code: due.code,
              month,
              dueOn: dueDate(month, due),
            })),
        )
        .filter((d) => d.dueOn >= today)
        .sort((a, b) => a.dueOn.localeCompare(b.dueOn));
    });
  }

  /** False until the payroll rules holding the dates have been installed. */
  hasDates(tenant: TenantContext, today: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const s = await this.settings.read(db);
      const { rules } = await this.rules.inForce(
        db,
        s.rulePack,
        today,
        s.ptState,
      );
      return !!rules.complianceDues;
    });
  }

  /** Emails the chosen people once about each deposit that is near. */
  async remind(tenant: TenantContext, today: string) {
    const { complianceAlertEmails: to, complianceAlertDays: days } =
      await this.settings.get(tenant);
    if (!to.length) return 0;
    const until = new Date(Date.parse(today) + days * DAY_MS)
      .toISOString()
      .slice(0, 10);
    let sent = 0;
    for (const d of await this.upcoming(tenant, today)) {
      if (d.dueOn > until) continue;
      // Claimed first, so two sweeps cannot both send it.
      const [claimed] = await this.tenantDb.withTenantDb(tenant, (db) =>
        db
          .insert(prComplianceReminder)
          .values({ code: d.code, month: d.month })
          .onConflictDoNothing()
          .returning(),
      );
      if (!claimed) continue;
      try {
        for (const recipient of to)
          await this.notifications.sendEmail(
            tenant,
            recipient,
            `${NAMES[d.code]} for ${d.month} is due on ${d.dueOn}`,
            `The ${NAMES[d.code].toLowerCase()} from the ${d.month} payroll is to be deposited by ${d.dueOn}.`,
          );
        sent += 1;
      } catch (e) {
        await this.tenantDb.withTenantDb(tenant, (db) =>
          db
            .delete(prComplianceReminder)
            .where(
              and(
                eq(prComplianceReminder.code, d.code),
                eq(prComplianceReminder.month, d.month),
              ),
            ),
        );
        throw e;
      }
    }
    return sent;
  }
}
