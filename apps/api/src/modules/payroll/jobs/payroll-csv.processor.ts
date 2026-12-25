import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { minorToDecimal } from '@boilerplate/contracts';
import { Job } from 'bullmq';
import { toCsv } from '../../../core/common/csv';
import { StorageService } from '../../../core/storage/storage.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { PaymentsService } from '../payments.service';
import {
  PAYROLL_CSV_QUEUE,
  type PaymentFileJobData,
  type PaymentFileResult,
} from './payroll-csv.types';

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
  ) {
    super();
  }

  async process(job: Job<PaymentFileJobData>): Promise<PaymentFileResult> {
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
    const fileName = `salary-${file.month}-${job.data.runId.slice(0, 8)}.csv`;
    const uploaded = await this.storage.uploadFile({
      tenantId: job.data.tenant.tenantId,
      path: `exports/${fileName}`,
      content: Buffer.from(`\uFEFF${toCsv(rows)}`, 'utf8'),
      contentType: 'text/csv',
    });
    return { key: uploaded.key, fileName, rowCount: file.rows.length };
  }
}
