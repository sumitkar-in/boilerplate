import { Gstr2bService } from '../gstr2b.service';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { parseCsv, toCsv } from '../../../core/common/csv';
import { StorageService } from '../../../core/storage/storage.service';
import { BankStatementsService } from '../bank-statements.service';
import { CostCentresService } from '../cost-centres.service';
import { HsnCodesService, UqcService } from '../tax-masters.service';
import { DraftImportService } from '../draft-import.service';
import { csvSource } from './csv-sources';
import { PartiesService } from '../parties.service';
import { LedgersService } from '../ledgers.service';
import {
  ACCOUNTING_CSV_COLUMNS,
  ACCOUNTING_CSV_LIMITS,
  ACCOUNTING_CSV_QUEUE,
  ACCOUNTING_EXPORT_TYPES,
  ACCOUNTING_REPORT_RESOURCES,
  DRAFT_IMPORT_COLUMNS,
  DRAFT_IMPORT_RESOURCE,
  type AccountingCsvResource,
  type AccountingReportResource,
  type AccountingCsvExportJobData,
  type AccountingCsvExportResult,
  type AccountingCsvImportJobData,
  type AccountingCsvImportResult,
  type BankStatementJobData,
  type Gstr2bJobData,
} from './accounting-csv.types';
import { fromJobTenant } from './job-tenant';
import { PdfService } from '../../../core/pdf';
import { tableRows, type ExportTable } from '../domain/export-table';
import { toPdf } from '../prints/export.print';
import { statementCsv } from '../domain/statement-sheet';
import { toXlsx, xlsxRows } from '../domain/xlsx';
import { ReportExportService } from '../report-export.service';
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
    private readonly ledgers: LedgersService,
    private readonly parties: PartiesService,
    private readonly storage: StorageService,
    private readonly costCentres: CostCentresService,
    private readonly statements: BankStatementsService,
    private readonly hsnCodes: HsnCodesService,
    private readonly uqc: UqcService,
    private readonly gstReturns: GstReturnsService,
    private readonly einvoices: EinvoiceService,
    private readonly reports: ReportExportService,
    private readonly pdf: PdfService,
    private readonly tally: TallyExportService,
    private readonly drafts: DraftImportService,
    private readonly gstr2b: Gstr2bService,
  ) {
    super();
  }

  private source(resource: AccountingCsvResource) {
    return csvSource(resource, {
      ledgers: this.ledgers,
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
    | { period: string; lines: number }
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
      const { xlsx, ...statement } = data;
      if (xlsx) statement.csv = await statementCsv(xlsx);
      return this.statements.import(data.tenant, statement);
    }
    if (job.name === 'gstr-2b') {
      const data = (job as Job<Gstr2bJobData>).data;
      return this.gstr2b.import(fromJobTenant(data.tenant), data);
    }
    throw new Error(`Unknown job "${job.name}" on ${ACCOUNTING_CSV_QUEUE}`);
  }

  private async export(
    job: Job<AccountingCsvExportJobData>,
  ): Promise<AccountingCsvExportResult> {
    const { resource, format = 'csv' } = job.data;
    const tenant = fromJobTenant(job.data.tenant);
    if (resource === 'tally') return this.exportTally(job, tenant);
    const table = isReport(resource)
      ? await this.reports.table(tenant, resource, job.data.query)
      : await this.listTable(job, resource);
    const content = {
      csv: () => Buffer.from(`${BOM}${toCsv(tableRows(table))}`, 'utf8'),
      xlsx: () => toXlsx(table),
      pdf: () => this.pdf.render(tenant, toPdf(table)),
    }[format];
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const fileName = `accounting-${resource}-${stamp}.${format}`;
    const uploaded = await this.storage.uploadFile({
      tenantId: job.data.tenant.tenantId,
      path: `exports/${fileName}`,
      content: await content(),
      contentType: ACCOUNTING_EXPORT_TYPES[format],
    });
    await job.updateProgress(100);
    return { key: uploaded.key, fileName, rowCount: table.rows.length };
  }

  /** A master list or GST report, page by page through its CSV source. */
  private async listTable(
    job: Job<AccountingCsvExportJobData>,
    resource: AccountingCsvResource,
  ): Promise<ExportTable> {
    const tenant = fromJobTenant(job.data.tenant);
    // A report row is a sum, so it has no creation time.
    const stamped = !resource.startsWith('gst-');
    const columns = [
      ...ACCOUNTING_CSV_COLUMNS[resource].export,
      ...(stamped ? ['createdAt'] : []),
    ];
    const rows: ExportTable['rows'] = [];
    for (let offset = 0; ; offset += L.exportPageSize) {
      const page = await this.source(resource).page(
        tenant,
        job.data.query,
        L.exportPageSize,
        offset,
      );
      for (const row of page.rows)
        rows.push(Object.fromEntries(columns.map((c) => [c, cell(row[c])])));
      await job.updateProgress(
        Math.min(
          99,
          Math.round((rows.length / Math.max(1, page.matched)) * 100),
        ),
      );
      if (page.rows.length < L.exportPageSize) break;
    }
    return {
      title: resource,
      columns: columns.map((c) => ({ key: c, header: c })),
      rows,
    };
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
    const { resource, csv, xlsx } = job.data;
    const tenant = fromJobTenant(job.data.tenant);
    const [header, ...body] = xlsx
      ? await xlsxRows(Buffer.from(xlsx, 'base64'), {
          maxRows: L.maxImportRows,
          maxColumns: L.maxImportColumns,
          maxUnpackedBytes: L.maxXlsxUnpackedBytes,
        })
      : parseCsv(csv ?? '');
    const result: AccountingCsvImportResult = {
      rowsRead: body.length,
      created: 0,
      existing: 0,
      skipped: 0,
      errors: [],
    };
    if (!header) throw new Error('The file is empty');
    if (body.length > L.maxImportRows)
      throw new Error(`The file has more than ${L.maxImportRows} rows`);
    const columns: readonly string[] =
      resource === DRAFT_IMPORT_RESOURCE
        ? DRAFT_IMPORT_COLUMNS
        : ACCOUNTING_CSV_COLUMNS[resource].import;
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

    const read = (cells: string[]) => {
      const raw: Record<string, string> = {};
      keys.forEach((key, idx) => {
        const value = (cells[idx] ?? '').trim();
        if (key && value !== '') raw[key] = value;
      });
      return raw;
    };
    if (resource === DRAFT_IMPORT_RESOURCE) {
      const done = await this.drafts.import(
        tenant,
        body.map((cells, i) => ({ line: i + 2, raw: read(cells) })),
      );
      result.created = done.created;
      result.existing = done.existing;
      for (const e of done.errors) fail(e.line, e.message);
      await job.updateProgress(100);
      return result;
    }

    for (const [i, cells] of body.entries()) {
      const line = i + 2;
      const raw = read(cells);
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

const isReport = (r: string): r is AccountingReportResource =>
  (ACCOUNTING_REPORT_RESOURCES as readonly string[]).includes(r);

const cell = (v: unknown): string => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'number' || typeof v === 'bigint' || typeof v === 'boolean')
    return String(v);
  return JSON.stringify(v);
};
