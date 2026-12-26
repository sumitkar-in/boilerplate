import { randomUUID } from 'node:crypto';
import type { TaskExportFormat } from '@boilerplate/contracts';
import { Injectable } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { toCsv } from '../../core/common/csv';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { StorageService } from '../../core/storage/storage.service';
import { TASK_CSV_HEADER, tasksToJson } from './domain/task-csv';
import { task } from './entities/task';
import type { TaskCsvExportResult, TaskCsvTenant } from './jobs/task-csv.types';
import { TaskPeopleService } from './task-people.service';
import { visibleTasks } from './task-visibility';

@Injectable()
export class TaskExportFiles {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly people: TaskPeopleService,
    private readonly storage: StorageService,
  ) {}

  /** Writes the tasks this person may see to storage. */
  async build(
    tenant: TaskCsvTenant,
    projectId: string | undefined,
    format: TaskExportFormat = 'csv',
    folder = 'exports',
  ): Promise<TaskCsvExportResult> {
    const rows = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const people = await this.people.allEmployees(db);
      const emails = new Map(people.map((p) => [p.id, p.email]));
      const found = await db
        .select()
        .from(task)
        .where(
          and(
            projectId ? eq(task.projectId, projectId) : undefined,
            visibleTasks(tenant),
          ),
        )
        .orderBy(asc(task.createdAt));
      return found.map((row) => [
        row.taskKey,
        row.title,
        row.description,
        row.type,
        row.status,
        row.priority,
        emails.get(row.primaryAssigneeId ?? '') ?? '',
        row.labels.join(';'),
        row.startDate?.toISOString().slice(0, 10) ?? '',
        row.dueDate?.toISOString().slice(0, 10) ?? '',
        row.storyPoints?.toString() ?? '',
      ]);
    });
    const json = format === 'json';
    const fileName = `tasks-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${json ? 'json' : 'csv'}`;
    const { key } = await this.storage.uploadFile({
      tenantId: tenant.tenantId,
      // A folder per file: names repeat within a second, and one person must never get another's.
      path: `${folder}/${randomUUID()}/${fileName}`,
      content: Buffer.from(
        json ? tasksToJson(rows) : `\uFEFF${toCsv([TASK_CSV_HEADER, ...rows])}`,
        'utf8',
      ),
      contentType: json ? 'application/json' : 'text/csv',
    });
    return { key, fileName, rowCount: rows.length };
  }
}
