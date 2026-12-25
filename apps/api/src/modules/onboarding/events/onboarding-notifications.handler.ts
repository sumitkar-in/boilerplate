import {
  ONBOARDING_EVENTS,
  ONBOARDING_FEATURE_KEY,
} from '@boilerplate/contracts';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import {
  EventRegistry,
  type EventEnvelope,
  type EventHandlerContext,
} from '../../../core/events';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { UsersService } from '../../../core/users/users.service';
import { EmployeesService } from '../../employees';
import { NotificationsService } from '../../notifications/notifications.service';
import { onbJourney, onbTask } from '../entities/onboarding';

/** Welcomes the new hire and tells people about steps given to them. */
@Injectable()
export class OnboardingNotificationsHandler implements OnModuleInit {
  constructor(
    private readonly registry: EventRegistry,
    private readonly features: FeatureFlagsService,
    private readonly notifications: NotificationsService,
    private readonly employees: EmployeesService,
    private readonly users: UsersService,
  ) {}

  onModuleInit() {
    for (const eventType of Object.values(ONBOARDING_EVENTS))
      this.registry.register({
        eventType,
        name: `onboarding.notify-${eventType.split('.').slice(1).join('-')}`,
        featureKey: ONBOARDING_FEATURE_KEY,
        handle: (event, ctx) => this.handle(event, ctx),
      });
  }

  async handle(event: EventEnvelope, ctx: EventHandlerContext) {
    if (!(await this.features.isEnabled(ctx.tenant.id, 'notifications')))
      return;
    const tenant = {
      tenantId: ctx.tenant.id,
      schemaName: ctx.tenant.schemaName,
    } as TenantContext;
    const { journeyId, taskId } = event.payload as {
      journeyId?: string;
      taskId?: string;
    };
    if (taskId) {
      const [task] = await ctx.tx
        .select()
        .from(onbTask)
        .where(eq(onbTask.id, taskId));
      if (!task?.assigneeUserId) return;
      const email = (await this.users.emailsOf([task.assigneeUserId])).get(
        task.assigneeUserId,
      );
      if (email)
        await this.notifications.sendEmail(
          tenant,
          email,
          `Onboarding task: ${task.title}`,
          `You have an onboarding task due on ${task.dueOn}: ${task.title}`,
        );
      return;
    }
    const [journey] = await ctx.tx
      .select()
      .from(onbJourney)
      .where(eq(onbJourney.id, journeyId as string));
    if (!journey) return;
    const employee = await this.employees.findOne(tenant, journey.employeeId);
    await this.notifications.sendEmail(
      tenant,
      employee.email,
      'Welcome aboard',
      `Hello ${employee.name},\n\nYour onboarding has started. Your joining date is ${journey.joiningDate}.`,
    );
  }
}
