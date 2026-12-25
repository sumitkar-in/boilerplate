import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { LEAVE_UNITS_PER_DAY } from '@boilerplate/contracts';
import { toCsv } from '../../../core/common/csv';
import { StorageService } from '../../../core/storage/storage.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { LeaveOverviewService } from '../overview.service';
import {
  LEAVE_CSV_QUEUE,
  type LeaveCsvJobData,
  type LeaveCsvResult,
} from './leave-csv.types';

const PAGE_SIZE = 1000;
const HEADER = [
  'Employee',
  'Leave type',
  'Granted',
  'Carried forward',
  'Taken',
  'Encashed',
  'Lapsed',
  'Balance',
];

/** Worker side of the leave balance export; deliberately not registered in LeaveModule. */
@Processor(LEAVE_CSV_QUEUE)
export class LeaveCsvProcessor extends WorkerHost {
  constructor(
    private readonly overview: LeaveOverviewService,
    private readonly storage: StorageService,
  ) {
    super();
  }

  async process(job: Job<LeaveCsvJobData>): Promise<LeaveCsvResult> {
    const { tenant, year } = job.data;
    const rows: string[][] = [HEADER];
    const days = (units: number) => String(units / LEAVE_UNITS_PER_DAY);
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const page = await this.overview.balanceReport(tenant as TenantContext, {
        year,
        limit: PAGE_SIZE,
        offset,
      });
      for (const r of page.rows)
        rows.push([
          r.employeeName,
          r.leaveType,
          days(r.granted),
          days(r.carried),
          // What left the balance reads as an amount, as on screen.
          days(-r.taken),
          days(-r.encashed),
          days(-r.lapsed),
          days(r.balance),
        ]);
      if (page.rows.length < PAGE_SIZE) break;
    }
    const fileName = `leave-balances-${year}-${job.id}.csv`;
    const uploaded = await this.storage.uploadFile({
      tenantId: tenant.tenantId,
      path: `exports/${fileName}`,
      content: Buffer.from(`\uFEFF${toCsv(rows)}`, 'utf8'),
      contentType: 'text/csv',
    });
    return { key: uploaded.key, fileName, rowCount: rows.length - 1 };
  }
}
