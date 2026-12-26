import {
  LEAVE_FEATURE_KEY,
  LEAVE_UNITS_PER_DAY,
  TASK_WORKLOAD_SPAN_DAYS,
  TASK_WORKLOAD_WEEKS,
  type TaskWorkload,
} from '@boilerplate/contracts';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, isNull } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { LeaveCalendarService } from '../leave';
import { addDays, workload } from './domain/workload';
import type { WorkloadQueryDto } from './dto/workload.dto';
import { task } from './entities/task';
import { TaskPeopleService } from './task-people.service';
import { visibleTasks } from './task-visibility';

const day = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;

/** Who has too much on: open estimates against working hours, less holidays and leave. */
@Injectable()
export class TaskWorkloadService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly people: TaskPeopleService,
    private readonly clock: TenantClock,
    private readonly leave: LeaveCalendarService,
    private readonly config: ConfigService,
  ) {}

  async read(
    tenant: TenantContext,
    query: WorkloadQueryDto,
  ): Promise<TaskWorkload> {
    const today = await this.clock.today(tenant);
    const asked = (query.from ?? today).slice(0, 10);
    // Weeks start on Monday.
    const from = addDays(asked, -((new Date(asked).getUTCDay() + 6) % 7));
    const weeks = Array.from(
      { length: query.weeks ?? TASK_WORKLOAD_WEEKS.default },
      (_, i) => addDays(from, i * 7),
    );
    const { employees, rows } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => ({
        employees: await this.people.allEmployees(db),
        rows: await db
          .select()
          .from(task)
          .where(
            and(
              isNull(task.completedAt),
              isNull(task.archivedAt),
              visibleTasks(tenant),
            ),
          ),
      }),
    );
    // Estimates spread over each task's whole span, so days off are needed beyond the weeks shown.
    const last = rows.reduce(
      (latest, r) => {
        const due = day(r.dueDate);
        return due && due > latest ? due : latest;
      },
      addDays(from, weeks.length * 7 - 1),
    );
    const horizon = addDays(today, TASK_WORKLOAD_SPAN_DAYS);
    const available = await this.availability(
      tenant,
      from < today ? from : today,
      last < horizon ? last : horizon,
    );
    const figures = workload({
      weeks,
      today,
      people: employees.map((e) => e.id),
      tasks: rows.map((r) => ({
        assigneeIds: r.assigneeIds,
        start: day(r.startDate),
        due: day(r.dueDate),
        estimateMinutes: r.estimateMinutes,
      })),
      hoursPerDay: Number(
        this.config.getOrThrow('TASKS_CAPACITY_HOURS_PER_DAY'),
      ),
      available,
    });
    return {
      weeks,
      people: employees
        .map((e) => ({
          employeeId: e.id,
          name: e.name,
          ...figures.get(e.id)!,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  /** The Leave module's holidays, weekly off and approved leave where it is on. */
  private async availability(tenant: TenantContext, from: string, to: string) {
    const withLeave = tenant.enabledFeatures?.has(LEAVE_FEATURE_KEY);
    const calendar = withLeave
      ? await this.leave.calendar(tenant)
      : {
          weeklyOff: String(this.config.getOrThrow('TASKS_CAPACITY_WEEKLY_OFF'))
            .split(',')
            .map(Number),
          holidays: new Set<string>(),
        };
    const taken = withLeave
      ? await this.leave.approvedDays(tenant, from, to)
      : null;
    return (person: string, date: string) => {
      if (
        calendar.weeklyOff.includes(new Date(date).getUTCDay()) ||
        calendar.holidays.has(date)
      )
        return 0;
      const units = taken?.get(person)?.get(date)?.units ?? 0;
      return Math.max(0, 1 - units / LEAVE_UNITS_PER_DAY);
    };
  }
}
