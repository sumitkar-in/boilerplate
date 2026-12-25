import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { APPROVAL_REMINDER_EVENT } from '@boilerplate/contracts';
import { CORE_DB, type CoreDb } from '../../core/database/database.providers';
import {
  tenantMemberships,
  users,
} from '../../core/database/schema/core-schema';
import { ApprovalsService } from '../../core/approvals';
import { EventRegistry } from '../../core/events/event-registry.service';
import { TenantsService } from '../../core/tenants/tenants.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { NotificationsService } from './notifications.service';

type Reminder = { requestId: string; userIds: string[] };

/** Emails the approvers a waiting request is assigned to. */
@Injectable()
export class ApprovalReminderHandler implements OnModuleInit {
  constructor(
    private readonly events: EventRegistry,
    private readonly notifications: NotificationsService,
    private readonly tenants: TenantsService,
    private readonly approvals: ApprovalsService,
    @Inject(CORE_DB) private readonly db: CoreDb,
  ) {}

  onModuleInit() {
    this.events.register({
      eventType: APPROVAL_REMINDER_EVENT,
      name: 'notifications.approval-reminder',
      featureKey: 'notifications',
      handle: async (event, ctx) => {
        const reminder = event.payload as Reminder;
        const { title } = await this.approvals.summary(
          ctx.tx,
          reminder.requestId,
        );
        if (title) await this.send(title, reminder.userIds, ctx.tenant);
      },
    });
  }

  private async send(
    title: string,
    userIds: string[],
    tenant: { id: string; schemaName: string },
  ) {
    if (!userIds.length) return;
    const record = await this.tenants.findById(tenant.id);
    if (!record) return;
    const context = {
      tenantId: tenant.id,
      tenantSlug: record.slug,
      schemaName: tenant.schemaName,
    } as TenantContext;
    const people = await this.db
      .select({ email: users.email })
      .from(users)
      .innerJoin(tenantMemberships, eq(tenantMemberships.userId, users.id))
      .where(
        and(
          inArray(users.id, userIds),
          eq(tenantMemberships.tenantId, tenant.id),
          eq(tenantMemberships.status, 'active'),
        ),
      );
    for (const { email } of people)
      await this.notifications.sendEmail(
        context,
        email,
        'A request is waiting for your approval',
        `${title} is waiting for your decision.`,
      );
  }
}
