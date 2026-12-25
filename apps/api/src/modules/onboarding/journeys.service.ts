import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ONBOARDING_EVENTS } from '@boilerplate/contracts';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { EventsService } from '../../core/events';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { ProfilesService, UserLinksService } from '../people';
import { dueDate, isFinished } from './domain/rules';
import type { StartJourneyDto, UpdateTaskDto } from './dto/onboarding.dto';
import { onbJourney, onbTask, onbTemplateTask } from './entities/onboarding';

const journeyList: ListQueryConfig = {
  fields: {
    status: onbJourney.status,
    joiningDate: onbJourney.joiningDate,
    createdAt: onbJourney.createdAt,
  },
  searchFields: [],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

@Injectable()
export class JourneysService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly events: EventsService,
    private readonly employees: EmployeesService,
    private readonly profiles: ProfilesService,
    private readonly links: UserLinksService,
  ) {}

  async list(tenant: TenantContext, query: ListQueryDto) {
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, onbJourney, query, journeyList),
    );
    return this.employees.named(tenant, page);
  }

  async find(tenant: TenantContext, id: string) {
    const found = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [journey] = await db
        .select()
        .from(onbJourney)
        .where(eq(onbJourney.id, id));
      assertFound(journey, 'Onboarding');
      const tasks = await db
        .select()
        .from(onbTask)
        .where(eq(onbTask.journeyId, id))
        .orderBy(asc(onbTask.sortOrder));
      return { ...journey, tasks };
    });
    const employee = await this.employees.findOne(tenant, found.employeeId);
    return { ...found, employeeName: employee.name };
  }

  private async joiningDateOf(tenant: TenantContext, dto: StartJourneyDto) {
    if (dto.joiningDate) return dto.joiningDate;
    const profile = await this.profiles
      .findOne(tenant, dto.employeeId)
      .catch(() => undefined);
    if (!profile?.joiningDate)
      throw new BadRequestException(
        'Give a joining date: this person has none on their profile',
      );
    return profile.joiningDate;
  }

  /** Copies the checklist into tasks with their own due dates and people. */
  async start(tenant: TenantContext, dto: StartJourneyDto) {
    await this.employees.findOne(tenant, dto.employeeId);
    const joiningDate = await this.joiningDateOf(tenant, dto);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const steps = await tx
          .select()
          .from(onbTemplateTask)
          .where(eq(onbTemplateTask.templateId, dto.templateId))
          .orderBy(asc(onbTemplateTask.sortOrder));
        if (!steps.length)
          throw new BadRequestException('That checklist has no steps');
        const manager = await this.managerUserId(tx, dto.employeeId);
        const [journey] = await tx
          .insert(onbJourney)
          .values({
            employeeId: dto.employeeId,
            templateId: dto.templateId,
            joiningDate,
            startedBy: tenant.userId,
          })
          .returning();
        const tasks = await tx
          .insert(onbTask)
          .values(
            steps.map((s) => ({
              journeyId: journey.id,
              title: s.title,
              kind: s.kind,
              assignedTo: s.assignedTo,
              isRequired: s.isRequired,
              sortOrder: s.sortOrder,
              dueOn: dueDate(joiningDate, s.dueDays),
              assigneeUserId: s.assignedTo === 'manager' ? manager : null,
            })),
          )
          .returning();
        await this.events.publish(tx, {
          type: ONBOARDING_EVENTS.journeyStarted,
          payload: { journeyId: journey.id },
        });
        for (const task of tasks.filter((t) => t.assigneeUserId))
          await this.assigned(tx, task.id);
        return journey;
      }),
    );
  }

  private async managerUserId(tx: NodePgDatabase, employeeId: string) {
    const chain = await this.employees.managerChain(tx, employeeId);
    const [userId] = await this.links.userIdsFor(tx, chain.slice(0, 1));
    return userId ?? null;
  }

  private assigned(tx: NodePgDatabase, taskId: string) {
    return this.events.publish(tx, {
      type: ONBOARDING_EVENTS.taskAssigned,
      payload: { taskId },
    });
  }

  async cancel(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const journey = await this.lockActive(tx, id);
        const [row] = await tx
          .update(onbJourney)
          .set({ status: 'cancelled' })
          .where(eq(onbJourney.id, journey.id))
          .returning();
        return row;
      }),
    );
  }

  private async lock(tx: NodePgDatabase, journeyId: string) {
    const [journey] = await tx
      .select()
      .from(onbJourney)
      .where(eq(onbJourney.id, journeyId))
      .for('update');
    assertFound(journey, 'Onboarding');
    return journey;
  }

  private async lockActive(tx: NodePgDatabase, journeyId: string) {
    const journey = await this.lock(tx, journeyId);
    if (journey.status !== 'active')
      throw new ConflictException(`This onboarding is ${journey.status}`);
    return journey;
  }

  /** Changes a task and closes the journey when that was the last required one. */
  async updateTask(
    tenant: TenantContext,
    taskId: string,
    dto: UpdateTaskDto,
    allowed: (
      task: typeof onbTask.$inferSelect,
      journey: typeof onbJourney.$inferSelect,
    ) => boolean = () => true,
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [found] = await tx
          .select()
          .from(onbTask)
          .where(eq(onbTask.id, taskId));
        assertFound(found, 'Task');
        const journey = await this.lock(tx, found.journeyId);
        // Somebody else's task reads as missing rather than forbidden.
        assertFound(allowed(found, journey) ? found : undefined, 'Task');
        // Optional steps stay open after the journey closes.
        const late = journey.status === 'completed' && !found.isRequired;
        if (journey.status !== 'active' && !late)
          throw new ConflictException(`This onboarding is ${journey.status}`);
        // A time kept in the calendar changes there too, through the session.
        if (dto.startsAt !== undefined && found.calendarEventId)
          throw new ConflictException('Change the session instead');
        const done = dto.status && dto.status !== 'pending';
        const [row] = await tx
          .update(onbTask)
          .set({
            ...(dto.status && {
              status: dto.status,
              completedAt: done ? new Date() : null,
              completedBy: done ? tenant.userId : null,
            }),
            ...(dto.assigneeUserId !== undefined && {
              assigneeUserId: dto.assigneeUserId,
            }),
            ...(dto.startsAt !== undefined && {
              startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
            }),
          })
          .where(eq(onbTask.id, taskId))
          .returning();
        if (dto.assigneeUserId && dto.assigneeUserId !== found.assigneeUserId)
          await this.assigned(tx, taskId);
        const all = await tx
          .select()
          .from(onbTask)
          .where(eq(onbTask.journeyId, journey.id));
        if (dto.status && journey.status === 'active' && isFinished(all))
          await tx
            .update(onbJourney)
            .set({ status: 'completed', completedAt: new Date() })
            .where(eq(onbJourney.id, journey.id));
        return row;
      }),
    );
  }
}
