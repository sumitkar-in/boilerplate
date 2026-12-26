import { TdsReturnService } from '../tds-return.service';
import type { TdsJobData } from './payroll-csv.types';
import { PayslipNoticeService } from '../payslip-notice.service';
import { NOTICE_JOB, type NoticeJobData } from './payroll-csv.types';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { minorToDecimal } from '@boilerplate/contracts';
import { Job } from 'bullmq';
import { toCsv } from '../../../core/common/csv';
import { PdfService } from '../../../core/pdf';
import { StorageService } from '../../../core/storage/storage.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { MAIN_COMPANY, payslipParts } from '../domain/companies';
import { registerRows } from '../domain/register';
import { EcrService } from '../ecr.service';
import { EsiReturnService } from '../esi-return.service';
import { PaymentsService } from '../payments.service';
import { WeeklyDocumentsService } from '../weekly-documents.service';
import { RunsService } from '../runs.service';
import { payslipBookPdf } from '../prints/payroll.print';
import {
  PAYROLL_CSV_QUEUE,
  type PaymentFileJobData,
  type EcrJobData,
  type PaymentFileResult,
  type PayslipsJobData,
} from './payroll-csv.types';

const suffix = (company?: string) =>
  company && company !== MAIN_COMPANY ? `-${company.slice(0, 8)}` : '';

const HEADER = [
  'Employee Code',
  'Name',
  'Account Number',
  'Bank Code',
  'Amount',
  'Currency',
  'Narration',
];

/** Worker side of the payment file; deliberately not registered in PayrollModule. */
@Processor(PAYROLL_CSV_QUEUE, { concurrency: 1 })
export class PayrollCsvProcessor extends WorkerHost {
  private readonly logger = new Logger(PayrollCsvProcessor.name);

  constructor(
    private readonly payments: PaymentsService,
    private readonly storage: StorageService,
    private readonly runs: RunsService,
    private readonly pdf: PdfService,
    private readonly returns: EcrService,
    private readonly insurance: EsiReturnService,
    private readonly notices: PayslipNoticeService,
    private readonly taxReturns: TdsReturnService,
    private readonly weeklyPay: WeeklyDocumentsService,
  ) {
    super();
  }

  async process(job: Job<PaymentFileJobData>): Promise<PaymentFileResult> {
    if (job.name === NOTICE_JOB) return this.notify(job);
    if (job.name === 'salary-register') return this.register(job);
    if (job.name === 'payslips') return this.payslips(job);
    if (job.name === 'ecr') return this.ecr(job);
    if (job.name === 'esi-return') return this.esiReturn(job);
    if (job.name === 'tds-return') return this.tdsReturn(job);
    if (job.name === 'weekly-payment-file') return this.weeklyFile(job);
    if (job.name !== 'payment-file')
      throw new Error(`Unknown job "${job.name}" on ${PAYROLL_CSV_QUEUE}`);
    // Never log the rows: they hold bank account numbers.
    this.logger.log(`Building payment file for job ${job.id}`);
    const tenant = job.data.tenant as unknown as TenantContext;
    const file = await this.payments.rows(
      tenant,
      job.data.runId,
      job.data.batch,
    );
    const rows = [
      HEADER,
      ...file.rows.map((r) => [
        r.code,
        r.name,
        r.account,
        r.bankCode,
        minorToDecimal(r.netMinor, file.currency),
        file.currency,
        `Salary ${file.month}`,
      ]),
    ];
    return this.upload(
      job,
      `salary-${file.month}-${job.data.runId.slice(0, 8)}.csv`,
      rows,
      file.rows.length,
    );
  }

  private async weeklyFile(job: Job<PaymentFileJobData>) {
    const tenant = job.data.tenant as unknown as TenantContext;
    const file = await this.weeklyPay.rows(tenant, job.data.batch);
    return this.upload(
      job,
      `wages-${file.weekStart}-${job.data.batch.slice(0, 8)}.csv`,
      [
        // No employee code for a week's wages: the account identifies the payee.
        HEADER.slice(1),
        ...file.rows.map((r) => [
          r.name,
          r.account,
          r.bankCode,
          minorToDecimal(r.amountMinor, r.currency),
          r.currency,
          `Wages ${file.weekStart}`,
        ]),
      ],
      file.rows.length,
    );
  }

  /** No file comes of it; the result only counts who was told. */
  private async notify(job: Job<PaymentFileJobData>) {
    const { tenant, runId, month } = job.data as unknown as NoticeJobData;
    const { sent } = await this.notices.send(
      tenant as unknown as TenantContext,
      runId,
      month,
    );
    return { key: '', fileName: '', rowCount: sent };
  }

  private async register(job: Job<PaymentFileJobData>) {
    const tenant = job.data.tenant as unknown as TenantContext;
    const run = await this.runs.get(tenant, job.data.runId);
    return this.upload(
      job,
      `register-${run.month}-${job.data.runId.slice(0, 8)}.csv`,
      registerRows(run.payslips, run.currency),
      run.payslips.length,
    );
  }

  private async payslips(job: Job<PaymentFileJobData>) {
    const tenant = job.data.tenant as unknown as TenantContext;
    const { runId, locale, part, size } =
      job.data as unknown as PayslipsJobData;
    const run = await this.runs.get(tenant, runId);
    const own = payslipParts(run.payslips, size)[part - 1] ?? [];
    const doc = payslipBookPdf(
      run.month,
      own.map((p) => ({
        ...p,
        month: run.month,
        currency: run.currency,
      })),
      locale,
    );
    doc.entityId = own[0]?.entityId ?? null;
    const fileName = `payslips-${run.month}-${runId.slice(0, 8)}-${part}.pdf`;
    const uploaded = await this.storage.uploadFile({
      tenantId: job.data.tenant.tenantId,
      path: `exports/${fileName}`,
      content: await this.pdf.render(tenant, doc),
      contentType: 'application/pdf',
    });
    return {
      key: uploaded.key,
      fileName,
      rowCount: doc.blocks.filter((b) => b.type === 'pageBreak').length + 1,
    };
  }

  private async ecr(job: Job<PaymentFileJobData>) {
    const tenant = job.data.tenant as unknown as TenantContext;
    const { month, company } = job.data as unknown as EcrJobData;
    const file = await this.returns.file(tenant, month, company);
    const fileName = `ecr-${month}${suffix(company)}.txt`;
    // Exactly the bytes the portal reads: no byte order mark and no quoting.
    const uploaded = await this.storage.uploadFile({
      tenantId: job.data.tenant.tenantId,
      path: `exports/${fileName}`,
      content: Buffer.from(file.content, 'utf8'),
      contentType: 'text/plain',
    });
    return { key: uploaded.key, fileName, rowCount: file.rows };
  }

  private async esiReturn(job: Job<PaymentFileJobData>) {
    const tenant = job.data.tenant as unknown as TenantContext;
    const { month, company } = job.data as unknown as EcrJobData;
    const file = await this.insurance.file(tenant, month, company);
    const fileName = `esic-${month}${suffix(company)}.csv`;
    const uploaded = await this.storage.uploadFile({
      tenantId: job.data.tenant.tenantId,
      path: `exports/${fileName}`,
      content: Buffer.from(file.content, 'utf8'),
      contentType: 'text/csv',
    });
    return { key: uploaded.key, fileName, rowCount: file.rows };
  }

  private async tdsReturn(job: Job<PaymentFileJobData>) {
    const tenant = job.data.tenant as unknown as TenantContext;
    const { year, quarter, company } = job.data as unknown as TdsJobData;
    const file = await this.taxReturns.file(tenant, year, quarter, company);
    return this.upload(
      job,
      `salary-tax-${year}-q${quarter}${suffix(company)}.csv`,
      file.rows,
      file.employees,
    );
  }

  private async upload(
    job: Job<PaymentFileJobData>,
    fileName: string,
    rows: string[][],
    rowCount: number,
  ): Promise<PaymentFileResult> {
    const uploaded = await this.storage.uploadFile({
      tenantId: job.data.tenant.tenantId,
      path: `exports/${fileName}`,
      content: Buffer.from(`\uFEFF${toCsv(rows)}`, 'utf8'),
      contentType: 'text/csv',
    });
    return { key: uploaded.key, fileName, rowCount };
  }
}
