import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { PAYROLL_EVENTS } from '@boilerplate/contracts';
import { CORE_DB, type CoreDb } from '../../core/database/database.providers';
import {
  tenantMemberships,
  users,
} from '../../core/database/schema/core-schema';
import { EventRegistry } from '../../core/events/event-registry.service';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { TenantsService } from '../../core/tenants/tenants.service';
import { NotificationsService } from '../notifications';
import { UserLinksService } from '../people';
import { prPayslip } from './entities/payroll';

/** Tells the people paid by an approved run that their payslip is there. The message carries no amounts. */
@Injectable()
export class PayslipNoticeHandler implements OnModuleInit {
  constructor(
    private readonly events: EventRegistry,
    private readonly notifications: NotificationsService,
    private readonly features: FeatureFlagsService,
    private readonly tenants: TenantsService,
    private readonly links: UserLinksService,
    @Inject(CORE_DB) private readonly db: CoreDb,
  ) {}

  onModuleInit() {
    this.events.register({
      eventType: PAYROLL_EVENTS.approved,
      name: 'payroll.payslip-notice',
      featureKey: 'payroll',
      handle: async (event, ctx) => {
        const { runId, month } = event.payload as {
          runId: string;
          month: string;
        };
        if (!(await this.features.isEnabled(ctx.tenant.id, 'notifications')))
          return;
        const paid = await ctx.tx
          .select({ employeeId: prPayslip.employeeId })
          .from(prPayslip)
          .where(eq(prPayslip.runId, runId));
        const userIds = await this.links.userIdsFor(
          ctx.tx,
          paid.map((p) => p.employeeId),
        );
        await this.send(month, userIds, ctx.tenant);
      },
    });
  }

  private async send(
    month: string,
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
        `Your payslip for ${month}`,
        `Your payslip for ${month} is ready. Sign in to see and download it.`,
      );
  }
}
