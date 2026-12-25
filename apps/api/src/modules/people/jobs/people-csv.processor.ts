import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { parseCsv, toCsv } from '../../../core/common/csv';
import { StorageService } from '../../../core/storage/storage.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { EmployeesService } from '../../employees';
import { ProfilesService } from '../profiles.service';
import {
  PEOPLE_CSV_QUEUE,
  type CsvJobTenant,
  type PeopleCsvExportJobData,
  type PeopleCsvExportResult,
  type PeopleCsvImportJobData,
  type PeopleCsvImportResult,
} from './people-csv.types';

const PAGE_SIZE = 1000;
const MAX_REPORTED_ERRORS = 50;
/** National id, bank details and the other identifiers are never exported or imported through CSV. */
const EXPORT_HEADER = [
  'Employee Code',
  'Name',
  'Email',
  'Type',
  'Work Time',
  'Designation',
  'Joining Date',
  'Leaving Date',
  'Status',
];

/** Worker side of the People CSV pipeline; deliberately not registered in PeopleModule. */
@Processor(PEOPLE_CSV_QUEUE, { concurrency: 2 })
export class PeopleCsvProcessor extends WorkerHost {
  private readonly logger = new Logger(PeopleCsvProcessor.name);

  constructor(
    private readonly profiles: ProfilesService,
    private readonly employees: EmployeesService,
    private readonly storage: StorageService,
  ) {
    super();
  }

  async process(
    job: Job,
  ): Promise<PeopleCsvExportResult | PeopleCsvImportResult> {
    this.logger.log(`Processing ${job.name} job ${job.id}`);
    if (job.name === 'export')
      return this.handleExport(job as Job<PeopleCsvExportJobData>);
    if (job.name === 'import')
      return this.handleImport(job as Job<PeopleCsvImportJobData>);
    throw new Error(`Unknown job "${job.name}" on ${PEOPLE_CSV_QUEUE}`);
  }

  private ctx(tenant: CsvJobTenant): TenantContext {
    return tenant as unknown as TenantContext;
  }

  private async handleExport(
    job: Job<PeopleCsvExportJobData>,
  ): Promise<PeopleCsvExportResult> {
    const tenant = this.ctx(job.data.tenant);
    const rows: string[][] = [EXPORT_HEADER];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const page = await this.profiles.findAll(
        tenant,
        {
          limit: PAGE_SIZE,
          offset,
          status: job.data.status,
          type: job.data.type as never,
          workTime: job.data.workTime,
          branch: job.data.branch,
          company: job.data.company,
        },
        job.data.seeSuspensions,
        job.data.branches,
      );
      for (const r of page.rows) {
        const email = (await this.employees.findOne(tenant, r.employeeId))
          .email;
        rows.push([
          r.employeeCode,
          r.name,
          email,
          r.type,
          r.workTime,
          r.designation ?? '',
          r.joiningDate,
          r.leavingDate ?? '',
          r.status,
        ]);
      }
      await job.updateProgress(
        Math.min(
          99,
          Math.round(((rows.length - 1) / Math.max(1, page.total)) * 100),
        ),
      );
      if (page.rows.length < PAGE_SIZE) break;
    }
    const fileName = `hr-profiles-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
    const uploaded = await this.storage.uploadFile({
      tenantId: job.data.tenant.tenantId,
      path: `exports/${fileName}`,
      content: Buffer.from(`\uFEFF${toCsv(rows)}`, 'utf8'),
      contentType: 'text/csv',
    });
    await job.updateProgress(100);
    return { key: uploaded.key, fileName, rowCount: rows.length - 1 };
  }

  /** Creates profiles for existing employees, matched by email. A row with a problem is skipped and reported. */
  private async handleImport(
    job: Job<PeopleCsvImportJobData>,
  ): Promise<PeopleCsvImportResult> {
    const tenant = this.ctx(job.data.tenant);
    const parsed = parseCsv(job.data.csv);
    if (parsed.length < 2)
      throw new Error(
        'CSV must contain a header row and at least one data row',
      );
    const header = parsed[0].map((c) => c.trim().toLowerCase());
    const col = (name: string) => header.indexOf(name);
    const iWork = col('work time');
    const [iEmail, iType, iDesig, iJoin] = [
      col('email'),
      col('type'),
      col('designation'),
      col('joining date'),
    ];
    if (iEmail < 0 || iJoin < 0)
      throw new Error('CSV needs Email and Joining Date columns');
    const result: PeopleCsvImportResult = {
      rowsRead: parsed.length - 1,
      created: 0,
      skipped: 0,
      errors: [],
    };
    const fail = (line: number, message: string) => {
      result.skipped++;
      if (result.errors.length < MAX_REPORTED_ERRORS)
        result.errors.push({ line, message });
    };
    for (let i = 1; i < parsed.length; i++) {
      const row = parsed[i];
      const email = row[iEmail]?.trim();
      if (!email) {
        fail(i + 1, 'Email is empty');
        continue;
      }
      const found = await this.employees.findAll(tenant, {
        search: email,
        limit: 5,
      });
      const emp = found.rows.find(
        (e) => e.email.toLowerCase() === email.toLowerCase(),
      );
      if (!emp) {
        fail(i + 1, `No employee with email ${email}`);
        continue;
      }
      try {
        await this.profiles.create(tenant, {
          employeeId: emp.id,
          joiningDate: row[iJoin]?.trim(),
          type: (iType >= 0 && row[iType]?.trim()
            ? row[iType].trim()
            : undefined) as never,
          workTime: (iWork >= 0 && row[iWork]?.trim()
            ? row[iWork].trim()
            : undefined) as never,
          designation:
            iDesig >= 0 ? row[iDesig]?.trim() || undefined : undefined,
        });
        result.created++;
      } catch (e) {
        fail(i + 1, e instanceof Error ? e.message : 'Could not import row');
      }
      await job.updateProgress(Math.round((i / (parsed.length - 1)) * 100));
    }
    return result;
  }
}
