import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, eq, isNotNull } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { MembershipsService } from '../../core/tenants/memberships.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { UsersService } from '../../core/users/users.service';
import { CalendarService } from '../calendar';
import { EmployeesService } from '../employees';
import { UserLinksService } from '../people';
import type { SessionDto } from './dto/onboarding.dto';
import { onbJourney, onbTask } from './entities/onboarding';

/** Induction steps as company calendar entries with their attendees. */
@Injectable()
export class InductionService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly calendar: CalendarService,
    private readonly employees: EmployeesService,
    private readonly links: UserLinksService,
    private readonly users: UsersService,
    private readonly memberships: MembershipsService,
  ) {}

  async schedule(tenant: TenantContext, taskId: string, dto: SessionDto) {
    if (!tenant.enabledFeatures.has('calendar'))
      throw new ConflictException('Turn on Calendar to schedule a session');
    if (Date.parse(dto.endsAt) <= Date.parse(dto.startsAt))
      throw new BadRequestException('A session ends after it starts');
    const { task, journey } = await this.open(tenant, taskId);
    const event = {
      title: task.title,
      startAt: dto.startsAt,
      endAt: dto.endsAt,
      location: dto.location ?? '',
      status: 'confirmed' as const,
      // A private entry is hidden even from its attendees.
      visibility: 'public' as const,
      attendees: await this.attendees(tenant, journey.employeeId, dto),
    };
    // The entry may have been deleted from the calendar; then a new one is made.
    const kept =
      task.calendarEventId &&
      (await this.calendar.reschedule(tenant, task.calendarEventId, event));
    const saved = kept || (await this.calendar.create(tenant, event));
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(onbTask)
        .set({ startsAt: new Date(dto.startsAt), calendarEventId: saved.id })
        .where(eq(onbTask.id, taskId)),
    );
    return { taskId, calendarEventId: saved.id };
  }

  /** Marks the sessions of a cancelled onboarding as cancelled. */
  async cancelFor(tenant: TenantContext, journeyId: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ eventId: onbTask.calendarEventId })
        .from(onbTask)
        .where(
          and(
            eq(onbTask.journeyId, journeyId),
            eq(onbTask.status, 'pending'),
            isNotNull(onbTask.calendarEventId),
          ),
        ),
    );
    for (const { eventId } of rows)
      await this.calendar.reschedule(tenant, eventId as string, {
        status: 'cancelled',
      });
  }

  private async open(tenant: TenantContext, taskId: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ task: onbTask, journey: onbJourney })
        .from(onbTask)
        .innerJoin(onbJourney, eq(onbJourney.id, onbTask.journeyId))
        .where(eq(onbTask.id, taskId)),
    );
    assertFound(row, 'Task');
    if (row.task.kind !== 'induction')
      throw new BadRequestException('Only an induction step has a session');
    if (row.journey.status === 'cancelled' || row.task.status !== 'pending')
      throw new ConflictException('This step is closed');
    return row;
  }

  /** The new joiner and the chosen members; anyone outside the company is refused. */
  private async attendees(
    tenant: TenantContext,
    employeeId: string,
    dto: SessionDto,
  ) {
    const joiner = await this.employees.findOne(tenant, employeeId);
    const joinerUserId = await this.links.userIdFor(tenant, employeeId);
    const ids = [...new Set(dto.attendeeUserIds)].filter(
      (id) => id !== joinerUserId,
    );
    for (const id of ids)
      if (!(await this.memberships.getMembership(tenant.tenantId, id)))
        throw new BadRequestException('Attendees must be members');
    const emails = await this.users.emailsOf(ids);
    return [
      {
        userId: joinerUserId ?? undefined,
        employeeId,
        email: joiner.email,
        name: joiner.name,
      },
      ...ids.map((id) => ({ userId: id, email: emails.get(id) as string })),
    ];
  }
}
