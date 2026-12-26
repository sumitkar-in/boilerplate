import { payslipParts } from './domain/companies';
import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import { StorageService } from '../../core/storage/storage.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  PAYROLL_CSV_QUEUE,
  type EcrJobData,
  type PaymentFileJobData,
  type PaymentFileResult,
  type RegisterJobData,
  type TdsJobData,
} from './jobs/payroll-csv.types';
import { EcrService } from './ecr.service';
import { EsiReturnService } from './esi-return.service';
import { TdsReturnService } from './tds-return.service';
import { PayslipPages } from './prints/payslip-pages';
import { PaymentsService } from './payments.service';
import { RunsService } from './runs.service';
import { WeeklyDocumentsService } from './weekly-documents.service';

const JOB_RETENTION = { age: 24 * 60 * 60 };

/** Producer side of the payment-file pipeline: the worker builds the file; the API only queues, reports and serves it. */
@Injectable()
export class PayrollCsvService {
  constructor(
    @InjectQueue(PAYROLL_CSV_QUEUE)
    private readonly queue: Queue<
      PaymentFileJobData | RegisterJobData | EcrJobData | TdsJobData
    >,
    private readonly storage: StorageService,
    private readonly payments: PaymentsService,
    private readonly runs: RunsService,
    private readonly pdf: PayslipPages,
    private readonly returns: EcrService,
    private readonly insurance: EsiReturnService,
    private readonly taxReturns: TdsReturnService,
    private readonly weeklyPay: WeeklyDocumentsService,
  ) {}

  /** Claims who is to be paid first, so a missing bank account fails here and not in a job nobody watches. */
  async enqueue(tenant: TenantContext, runId: string) {
    return this.queueFile(
      tenant,
      runId,
      await this.payments.claim(tenant, runId),
    );
  }

  /** The bank file of a week's wages paid from one ledger, for those not yet in one. */
  async weekly(tenant: TenantContext, weekStart: string, ledgerId: string) {
    const batch = await this.weeklyPay.claim(tenant, weekStart, ledgerId);
    return this.add('weekly-payment-file', tenant, { batch });
  }

  /** An earlier weekly file, built again. */
  async weeklyAgain(tenant: TenantContext, batch: string) {
    await this.weeklyPay.rows(tenant, batch);
    return this.add('weekly-payment-file', tenant, { batch });
  }

  /** The salary register as a file, built in the worker like every export. */
  async register(tenant: TenantContext, runId: string) {
    return this.add('salary-register', tenant, { runId });
  }

  /** Checked here first, so a missing UAN is told to the person asking and not lost in a job. */
  async ecr(tenant: TenantContext, month: string, company?: string) {
    await this.returns.file(tenant, month, company);
    return this.add('ecr', tenant, { month, company });
  }

  async esiReturn(tenant: TenantContext, month: string, company?: string) {
    await this.insurance.file(tenant, month, company);
    return this.add('esi-return', tenant, { month, company });
  }

  /** Checked here first, for the same reason as the provident fund return. */
  async tdsReturn(
    tenant: TenantContext,
    year: number,
    quarter: number,
    company?: string,
  ) {
    await this.taxReturns.file(tenant, year, quarter, company);
    return this.add('tds-return', tenant, { year, quarter, company });
  }

  /** Payslips are issued only once a run is approved. */
  async payslips(
    tenant: TenantContext,
    runId: string,
    locale: string,
    part: number,
  ) {
    const run = await this.runs.get(tenant, runId);
    if (run.status === 'draft')
      throw new BadRequestException('Approve the run before issuing payslips');
    const size = this.pdf.payslipsPerFile;
    const parts = Math.max(1, payslipParts(run.payslips, size).length);
    if (part > parts) throw new BadRequestException(`There are ${parts} files`);
    const { jobId } = await this.add('payslips', tenant, {
      runId,
      locale,
      part,
      size,
    });
    return { jobId, parts };
  }

  /** Builds an earlier batch's file again: after a failed or expired job, or for another copy. */
  async rebuild(tenant: TenantContext, runId: string, batchId: string) {
    await this.payments.rows(tenant, runId, batchId);
    return this.queueFile(tenant, runId, batchId);
  }

  private queueFile(tenant: TenantContext, runId: string, batch: string) {
    return this.add('payment-file', tenant, { runId, batch });
  }

  private async add(
    name:
      | 'payment-file'
      | 'weekly-payment-file'
      | 'salary-register'
      | 'payslips'
      | 'ecr'
      | 'esi-return'
      | 'tds-return',
    tenant: TenantContext,
    data: {
      runId?: string;
      month?: string;
      batch?: string;
      locale?: string;
      part?: number;
      size?: number;
      year?: number;
      quarter?: number;
      company?: string;
    },
  ) {
    const job = await this.queue.add(
      name,
      {
        tenant: {
          tenantId: tenant.tenantId,
          tenantSlug: tenant.tenantSlug,
          schemaName: tenant.schemaName,
        },
        ...data,
      } as PaymentFileJobData | EcrJobData | RegisterJobData | TdsJobData,
      { removeOnComplete: JOB_RETENTION, removeOnFail: JOB_RETENTION },
    );
    return { jobId: String(job.id) };
  }

  private async owned(tenant: TenantContext, jobId: string) {
    const job = await this.queue.getJob(jobId);
    if (!job || job.data.tenant.tenantId !== tenant.tenantId)
      throw new NotFoundException('Job not found');
    return job;
  }

  async status(tenant: TenantContext, jobId: string) {
    const job = await this.owned(tenant, jobId);
    return {
      jobId: String(job.id),
      state: await job.getState(),
      result: (job.returnvalue as unknown) ?? null,
      error: job.failedReason ?? null,
    };
  }

  async download(tenant: TenantContext, jobId: string) {
    const job = await this.owned(tenant, jobId);
    if ((await job.getState()) !== 'completed')
      throw new BadRequestException('The file is not ready yet');
    const result = job.returnvalue as PaymentFileResult;
    const { buffer } = await this.storage.getFileBuffer(result.key);
    return { buffer, fileName: result.fileName };
  }
}
