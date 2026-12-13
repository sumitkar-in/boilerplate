import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Job } from 'bullmq';
import { parseCsv, toCsv } from '../../../core/common/csv';
import { StorageService } from '../../../core/storage/storage.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { AccountsService } from '../accounts.service';
import { ContactsService } from '../contacts.service';
import { DealsService } from '../deals.service';
import { CreateAccountDto } from '../dto/create-account.dto';
import { CreateContactDto } from '../dto/create-contact.dto';
import { CreateLeadDto } from '../dto/create-lead.dto';
import { LeadsService } from '../leads.service';
import {
  CRM_CSV_COLUMNS,
  CRM_CSV_QUEUE,
  type CrmCsvExportJobData,
  type CrmCsvExportResult,
  type CrmCsvImportJobData,
  type CrmCsvImportResult,
} from './crm-csv.types';

const BOM = String.fromCharCode(0xfeff);
const PAGE = 1000;
const MAX_ERRORS = 50;
const MAX_IMPORT_ROWS = 50_000;

/** Worker-only consumer (registered in WorkerModule, never in the API process). */
@Processor(CRM_CSV_QUEUE, { concurrency: 2 })
export class CrmCsvProcessor extends WorkerHost {
  private readonly logger = new Logger(CrmCsvProcessor.name);

  constructor(
    private readonly accounts: AccountsService,
    private readonly contacts: ContactsService,
    private readonly leads: LeadsService,
    private readonly deals: DealsService,
    private readonly storage: StorageService,
  ) {
    super();
  }

  async process(job: Job): Promise<CrmCsvExportResult | CrmCsvImportResult> {
    this.logger.log(`Processing ${job.name} job ${job.id}`);
    if (job.name === 'export')
      return this.export(job as Job<CrmCsvExportJobData>);
    if (job.name === 'import')
      return this.import(job as Job<CrmCsvImportJobData>);
    throw new Error(`Unknown job "${job.name}" on ${CRM_CSV_QUEUE}`);
  }

  private service(resource: 'accounts' | 'contacts' | 'leads' | 'deals') {
    return {
      accounts: this.accounts,
      contacts: this.contacts,
      leads: this.leads,
      deals: this.deals,
    }[resource];
  }

  private async export(
    job: Job<CrmCsvExportJobData>,
  ): Promise<CrmCsvExportResult> {
    const { resource, query } = job.data;
    const tenant = job.data.tenant as unknown as TenantContext;
    const columns = CRM_CSV_COLUMNS[resource];
    const service = this.service(resource);
    const rows: string[][] = [[...columns, 'createdAt']];
    for (let offset = 0; ; offset += PAGE) {
      const page = await service.findAll(tenant, {
        ...query,
        limit: PAGE,
        offset,
      });
      for (const row of page.rows as Array<Record<string, unknown>>) {
        rows.push([
          ...columns.map((c) => cell(row[c])),
          row.createdAt instanceof Date
            ? row.createdAt.toISOString()
            : cell(row.createdAt),
        ]);
      }
      await job.updateProgress(
        Math.min(
          99,
          Math.round(((rows.length - 1) / Math.max(1, page.total)) * 100),
        ),
      );
      if (page.rows.length < PAGE) break;
    }
    const fileName = `crm-${resource}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
    const uploaded = await this.storage.uploadFile({
      tenantId: job.data.tenant.tenantId,
      path: `exports/${fileName}`,
      content: Buffer.from(`${BOM}${toCsv(rows)}`, 'utf8'),
      contentType: 'text/csv',
    });
    await job.updateProgress(100);
    return { key: uploaded.key, fileName, rowCount: rows.length - 1 };
  }

  private async import(
    job: Job<CrmCsvImportJobData>,
  ): Promise<CrmCsvImportResult> {
    const { resource, csv } = job.data;
    const tenant = job.data.tenant as unknown as TenantContext;
    const [header, ...body] = parseCsv(csv);
    const result: CrmCsvImportResult = {
      rowsRead: body.length,
      created: 0,
      skipped: 0,
      errors: [],
    };
    if (!header) throw new Error('CSV is empty');
    if (body.length > MAX_IMPORT_ROWS)
      throw new Error(`CSV has more than ${MAX_IMPORT_ROWS} rows`);
    const allowed = new Set(
      CRM_CSV_COLUMNS[resource].map((c) => c.toLowerCase()),
    );
    const keys = header.map((h) =>
      CRM_CSV_COLUMNS[resource].find(
        (c) => c.toLowerCase() === h.trim().toLowerCase(),
      ),
    );
    if (!keys.some(Boolean) || ![...allowed].length)
      throw new Error('No recognised columns in the header row');
    const Dto = {
      accounts: CreateAccountDto,
      contacts: CreateContactDto,
      leads: CreateLeadDto,
    }[resource];
    const service = {
      accounts: this.accounts,
      contacts: this.contacts,
      leads: this.leads,
    }[resource];

    for (const [i, cells] of body.entries()) {
      const line = i + 2;
      const raw: Record<string, string> = {};
      keys.forEach((key, idx) => {
        const value = (cells[idx] ?? '').trim();
        if (key && value !== '') raw[key] = value;
      });
      const dto = plainToInstance(Dto, raw);
      const problems = await validate(dto, {
        whitelist: true,
        forbidNonWhitelisted: false,
      });
      if (problems.length > 0) {
        result.skipped += 1;
        if (result.errors.length < MAX_ERRORS) {
          result.errors.push({
            line,
            message: problems
              .flatMap((p) => Object.values(p.constraints ?? {}))
              .join('; '),
          });
        }
        continue;
      }
      try {
        await service.createFromDto(tenant, dto);
        result.created += 1;
      } catch (e) {
        result.skipped += 1;
        if (result.errors.length < MAX_ERRORS) {
          result.errors.push({
            line,
            message:
              e instanceof Error ? e.message.slice(0, 200) : 'Insert failed',
          });
        }
      }
      if (i % 100 === 0)
        await job.updateProgress(
          Math.round((i / Math.max(1, body.length)) * 100),
        );
    }
    await job.updateProgress(100);
    return result;
  }
}

const cell = (v: unknown): string => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'bigint' || typeof v === 'boolean')
    return String(v);
  return JSON.stringify(v);
};
