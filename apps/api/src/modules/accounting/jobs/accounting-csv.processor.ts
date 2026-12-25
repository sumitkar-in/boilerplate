import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { parseCsv, toCsv } from '../../../core/common/csv';
import { StorageService } from '../../../core/storage/storage.service';
import { BankStatementsService } from '../bank-statements.service';
import { CostCentresService } from '../cost-centres.service';
import { HsnCodesService, UqcService } from '../tax-masters.service';
import { csvSource } from './csv-sources';
import { PartiesService } from '../parties.service';
import {
  ACCOUNTING_CSV_COLUMNS,
  ACCOUNTING_CSV_LIMITS,
  ACCOUNTING_CSV_QUEUE,
  type AccountingCsvExportJobData,
  type AccountingCsvExportResult,
  type AccountingCsvImportJobData,
  type AccountingCsvImportResult,
  type BankStatementJobData,
} from './accounting-csv.types';
import { fromJobTenant } from './job-tenant';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { TallyExportService } from '../tally-export.service';
import { GstReturnsService } from '../gst-returns.service';
import {
  EinvoiceService,
  GSP_SUBMIT_JOB,
  type GspJobData,
} from '../einvoice.service';

const BOM = String.fromCharCode(0xfeff);
const L = ACCOUNTING_CSV_LIMITS;

/** Worker-only consumer (registered in WorkerModule, never in the API process). */
@Processor(ACCOUNTING_CSV_QUEUE, { concurrency: L.concurrency })
export class AccountingCsvProcessor extends WorkerHost {
  private readonly logger = new Logger(AccountingCsvProcessor.name);

  constructor(
    private readonly parties: PartiesService,
    private readonly storage: StorageService,
    private readonly costCentres: CostCentresService,
    private readonly statements: BankStatementsService,
    private readonly hsnCodes: HsnCodesService,
    private readonly uqc: UqcService,
    private readonly gstReturns: GstReturnsService,
    private readonly einvoices: EinvoiceService,
    private readonly tally: TallyExportService,
  ) {
    super();
  }

  private source(resource: AccountingCsvImportJobData['resource']) {
    return csvSource(resource, {
      parties: this.parties,
      costCentres: this.costCentres,
      hsnCodes: this.hsnCodes,
      uqc: this.uqc,
      gstReturns: this.gstReturns,
    });
  }

  async process(
    job: Job,
  ): Promise<
    | AccountingCsvExportResult
    | AccountingCsvImportResult
    | { statementId: string; lines: number }
    | { voucherId: string }
  > {
    this.logger.log(`Processing ${job.name} job ${job.id}`);
    // E-invoice submissions share this queue: both are slow work for one tenant.
    if (job.name === GSP_SUBMIT_JOB) {
      await this.einvoices.send(job.data as GspJobData);
      return { voucherId: (job.data as GspJobData).voucherId };
    }
    if (job.name === 'export')
      return this.export(job as Job<AccountingCsvExportJobData>);
    if (job.name === 'import')
      return this.import(job as Job<AccountingCsvImportJobData>);
    if (job.name === 'bank-statement') {
      const data = (job as Job<BankStatementJobData>).data;
      return this.statements.import(data.tenant, data);
    }
    throw new Error(`Unknown job "${job.name}" on ${ACCOUNTING_CSV_QUEUE}`);
  }

  private async export(
    job: Job<AccountingCsvExportJobData>,
  ): Promise<AccountingCsvExportResult> {
    const { resource, query } = job.data;
    const tenant = fromJobTenant(job.data.tenant);
    if (resource === 'tally') return this.exportTally(job, tenant);
    const columns = ACCOUNTING_CSV_COLUMNS[resource].export;
    // A report row is a sum, so it has no creation time.
    const stamped = !resource.startsWith('gst-');
    const rows: string[][] = [[...columns, ...(stamped ? ['createdAt'] : [])]];
    for (let offset = 0; ; offset += L.exportPageSize) {
      const page = await this.source(resource).page(
        tenant,
        query,
        L.exportPageSize,
        offset,
      );
      for (const row of page.rows) {
        rows.push([
          ...columns.map((c) => cell(row[c])),
          ...(stamped
            ? [
                row.createdAt instanceof Date
                  ? row.createdAt.toISOString()
                  : cell(row.createdAt),
              ]
            : []),
        ]);
      }
      await job.updateProgress(
        Math.min(
          99,
          Math.round(((rows.length - 1) / Math.max(1, page.matched)) * 100),
        ),
      );
      if (page.rows.length < L.exportPageSize) break;
    }
    const fileName = `accounting-${resource}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
    const uploaded = await this.storage.uploadFile({
      tenantId: job.data.tenant.tenantId,
      path: `exports/${fileName}`,
      content: Buffer.from(`${BOM}${toCsv(rows)}`, 'utf8'),
      contentType: 'text/csv',
    });
    await job.updateProgress(100);
    return { key: uploaded.key, fileName, rowCount: rows.length - 1 };
  }

  private async exportTally(
    job: Job<AccountingCsvExportJobData>,
    tenant: TenantContext,
  ): Promise<AccountingCsvExportResult> {
    const { xml, vouchers } = await this.tally.build(tenant, job.data.query);
    const fileName = `tally-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.xml`;
    const uploaded = await this.storage.uploadFile({
      tenantId: job.data.tenant.tenantId,
      path: `exports/${fileName}`,
      content: Buffer.from(xml, 'utf8'),
      contentType: 'application/xml',
    });
    await job.updateProgress(100);
    return { key: uploaded.key, fileName, rowCount: vouchers };
  }

  /** Each row goes through the same create path as the API, so sub-ledgers and settings apply. */
  private async import(
    job: Job<AccountingCsvImportJobData>,
  ): Promise<AccountingCsvImportResult> {
    const { resource, csv } = job.data;
    const tenant = fromJobTenant(job.data.tenant);
    const [header, ...body] = parseCsv(csv);
    const result: AccountingCsvImportResult = {
      rowsRead: body.length,
      created: 0,
      existing: 0,
      skipped: 0,
      errors: [],
    };
    if (!header) throw new Error('CSV is empty');
    if (body.length > L.maxImportRows)
      throw new Error(`CSV has more than ${L.maxImportRows} rows`);
    const columns = ACCOUNTING_CSV_COLUMNS[resource].import;
    const keys = header.map((h) =>
      columns.find((c) => c.toLowerCase() === h.trim().toLowerCase()),
    );
    if (!keys.some(Boolean))
      throw new Error('No recognised columns in the header row');
    const fail = (line: number, message: string) => {
      result.skipped += 1;
      if (result.errors.length < L.maxReportedErrors)
        result.errors.push({ line, message });
    };

    for (const [i, cells] of body.entries()) {
      const line = i + 2;
      const raw: Record<string, string> = {};
      keys.forEach((key, idx) => {
        const value = (cells[idx] ?? '').trim();
        if (key && value !== '') raw[key] = value;
      });
      try {
        result[await this.source(resource).save(tenant, raw)] += 1;
      } catch (e) {
        fail(
          line,
          e instanceof Error ? e.message.slice(0, 200) : 'Insert failed',
        );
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
