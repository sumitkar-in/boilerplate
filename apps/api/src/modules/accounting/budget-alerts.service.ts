import { ORG_BRANCH_ACCESS_BYPASS } from '@boilerplate/contracts';
import { hasPermission } from '../../core/rbac/permissions';
import { Injectable } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { MemberAccessService } from '../../core/tenants/member-access.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { NotificationsService } from '../notifications';
import { BudgetsService } from './budgets.service';
import { acBudget, acBudgetLine } from './entities/budget';

/** Mails a budget's writer and approver when a line first passes its alert share. It warns; nothing is blocked. */
@Injectable()
export class BudgetAlertsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly budgets: BudgetsService,
    private readonly members: MemberAccessService,
    private readonly notifications: NotificationsService,
  ) {}

  async run(tenant: TenantContext): Promise<number> {
    const approved = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(acBudget).where(eq(acBudget.status, 'approved')),
    );
    let sent = 0;
    for (const budget of approved) sent += await this.alert(tenant, budget);
    return sent;
  }

  private async alert(
    tenant: TenantContext,
    budget: typeof acBudget.$inferSelect,
  ) {
    const people = [...new Set([budget.createdBy, budget.approvedBy])];
    const members = await Promise.all(
      people.map(async (userId) => {
        const access = userId
          ? await this.members.resolve(tenant.tenantId, userId)
          : null;
        return access && { userId: userId!, ...access };
      }),
    );
    const found = members.filter((m) => !!m);
    // Someone who sees every branch, so a company-wide overspend is not understated.
    const reader =
      found.find((m) =>
        hasPermission(m.permissions, ORG_BRANCH_ACCESS_BYPASS),
      ) ?? found[0];
    if (!reader) return 0;
    // Read as a person, so their branch limits apply to the figures.
    const as = {
      ...tenant,
      userId: reader.userId,
      permissions: reader.permissions,
    };
    const { rows } = await this.budgets.variance(as, budget.id);
    const over = rows.filter((r) => r.overspent);
    if (!over.length) return 0;
    const fresh = await this.tenantDb.withTenantDb(tenant, async (db) =>
      (
        await db
          .select()
          .from(acBudgetLine)
          .where(
            inArray(
              acBudgetLine.id,
              over.map((r) => r.lineId as string),
            ),
          )
      ).filter((l) => !l.alertedAt),
    );
    if (!fresh.length) return 0;
    const ids = new Set(fresh.map((l) => l.id));
    const body = over
      .filter((r) => ids.has(r.lineId as string))
      .map(
        (r) =>
          `${r.ledgerName as string}, ${r.periodStart as string} to ${r.periodEnd as string}`,
      )
      .join('\n');
    for (const member of found)
      await this.notifications.sendEmail(
        tenant,
        member.email,
        `Budget passed its alert level: ${budget.name}`,
        body,
      );
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(acBudgetLine)
        .set({ alertedAt: new Date() })
        .where(inArray(acBudgetLine.id, [...ids])),
    );
    return fresh.length;
  }
}
