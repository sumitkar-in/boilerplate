import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import { APPROVAL_REMINDER_EVENT } from '@boilerplate/contracts';
import { CORE_DB, type CoreDb } from '../../core/database/database.providers';
import { users } from '../../core/database/schema/core-schema';
import { EventRegistry } from '../../core/events/event-registry.service';
import { TenantsService } from '../../core/tenants/tenants.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { NotificationsService } from './notifications.service';

type Reminder = { requestId: string; title: string; userIds: string[] };

/** Emails the approvers a waiting request is assigned to. */
@Injectable()
export class ApprovalReminderHandler implements OnModuleInit {
  constructor(
    private readonly events: EventRegistry,
    private readonly notifications: NotificationsService,
    private readonly tenants: TenantsService,
    @Inject(CORE_DB) private readonly db: CoreDb,
  ) {}

  onModuleInit() {
    this.events.register({
      eventType: APPROVAL_REMINDER_EVENT,
      name: 'notifications.approval-reminder',
      featureKey: 'notifications',
      handle: async (event, ctx) =>
        this.send(event.payload as Reminder, ctx.tenant),
    });
  }

  private async send(
    { title, userIds }: Reminder,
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
      .where(inArray(users.id, userIds));
    for (const { email } of people)
      await this.notifications.sendEmail(
        context,
        email,
        'A request is waiting for your approval',
        `${title} is waiting for your decision.`,
      );
  }
}
