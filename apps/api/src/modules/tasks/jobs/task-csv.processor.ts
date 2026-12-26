import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { parseCsv } from '../../../core/common/csv';
import { TaskExportFiles } from '../task-export-files';
import { TenantDbService } from '../../../core/database/tenant-db.service';
import { columnIndex, jsonTable, parseTaskRow } from '../domain/task-csv';
import { TasksService } from '../tasks.service';
import {
  TASK_CSV_QUEUE,
  type TaskCsvExportJobData,
  type TaskCsvImportJobData,
  type TaskCsvImportResult,
} from './task-csv.types';

const MAX_REPORTED_ERRORS = 50;

/** Worker-only consumer of the task CSV queue. */
import { TaskPeopleService } from '../task-people.service';

@Processor(TASK_CSV_QUEUE, { concurrency: 2 })
export class TaskCsvProcessor extends WorkerHost {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly tasks: TasksService,
    private readonly people: TaskPeopleService,
    private readonly files: TaskExportFiles,
  ) {
    super();
  }

  process(job: Job) {
    if (job.name === 'export') {
      const { tenant, projectId, format } = job.data as TaskCsvExportJobData;
      return this.files.build(tenant, projectId, format);
    }
    if (job.name === 'import')
      return this.importTasks(job.data as TaskCsvImportJobData);
    throw new Error(`Unknown job "${job.name}" on ${TASK_CSV_QUEUE}`);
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
