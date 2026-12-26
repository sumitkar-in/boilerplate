import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { asc, eq, and } from 'drizzle-orm';
import { parseCsv, toCsv } from '../../../core/common/csv';
import { TenantDbService } from '../../../core/database/tenant-db.service';
import { StorageService } from '../../../core/storage/storage.service';
import {
  columnIndex,
  jsonTable,
  parseTaskRow,
  TASK_CSV_HEADER,
  tasksToJson,
} from '../domain/task-csv';
import { task } from '../entities/task';
import { TasksService } from '../tasks.service';
import {
  TASK_CSV_QUEUE,
  type TaskCsvExportJobData,
  type TaskCsvExportResult,
  type TaskCsvImportJobData,
  type TaskCsvImportResult,
} from './task-csv.types';

const MAX_REPORTED_ERRORS = 50;

/** Worker-only consumer of the task CSV queue. */
import { TaskPeopleService } from '../task-people.service';
import { visibleTasks } from '../task-visibility';

@Processor(TASK_CSV_QUEUE, { concurrency: 2 })
export class TaskCsvProcessor extends WorkerHost {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly tasks: TasksService,
    private readonly people: TaskPeopleService,
    private readonly storage: StorageService,
  ) {
    super();
  }

  process(job: Job) {
    if (job.name === 'export')
      return this.exportTasks(job.data as TaskCsvExportJobData);
    if (job.name === 'import')
      return this.importTasks(job.data as TaskCsvImportJobData);
    throw new Error(`Unknown job "${job.name}" on ${TASK_CSV_QUEUE}`);
  }

  private async exportTasks({
    tenant,
    projectId,
    format,
  }: TaskCsvExportJobData): Promise<TaskCsvExportResult> {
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
      path: `exports/${fileName}`,
      content: Buffer.from(
        json ? tasksToJson(rows) : `\uFEFF${toCsv([TASK_CSV_HEADER, ...rows])}`,
        'utf8',
      ),
      contentType: json ? 'application/json' : 'text/csv',
    });
    return { key, fileName, rowCount: rows.length };
  }

  /** Creates one task per row. Each row is its own transaction, so a bad row does not undo the rest. */
  private async importTasks({
    tenant,
    projectId,
    csv,
  }: TaskCsvImportJobData): Promise<TaskCsvImportResult> {
    // A CSV header never starts with a bracket.
    const isJson = csv.trimStart().startsWith('[');
    const [header, ...lines] = isJson ? jsonTable(csv) : parseCsv(csv);
    if (!header || !lines.length)
      throw new Error('The file must contain at least one task');
    const index = columnIndex(header);
    const result: TaskCsvImportResult = {
      total: lines.length,
      created: 0,
      skipped: 0,
      errors: [],
    };
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      const people = await this.people.allEmployees(db);
      const ids = new Map(people.map((p) => [p.email.toLowerCase(), p.id]));
      for (const [i, cells] of lines.entries()) {
        try {
          const { assigneeEmail, ...row } = parseTaskRow(cells, index);
          const assignee = assigneeEmail ? ids.get(assigneeEmail) : undefined;
          if (assigneeEmail && !assignee)
            throw new Error('No employee has that assignee email');
          await db.transaction((tx) =>
            this.tasks.insert(tx, tenant, {
              ...row,
              projectId,
              primaryAssigneeId: assignee,
            }),
          );
          result.created += 1;
        } catch (err) {
          result.skipped += 1;
          if (result.errors.length < MAX_REPORTED_ERRORS)
            result.errors.push({
              // A CSV line counts its header; a JSON item does not.
              line: isJson ? i + 1 : i + 2,
              message: err instanceof Error ? err.message : 'Row failed',
            });
        }
      }
    });
    return result;
  }
}
