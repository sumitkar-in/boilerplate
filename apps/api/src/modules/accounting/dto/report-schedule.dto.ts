import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import {
  REPORT_FREQUENCIES,
  type ReportFrequency,
} from '../../../core/common/report-period';
import {
  ACCOUNTING_EXPORT_FORMATS,
  type AccountingExportFormat,
} from '../jobs/accounting-csv.types';

/** Reports that make sense for a finished period, and whether they are read over it or at its end. */
export const SCHEDULABLE_REPORTS = {
  'trial-balance': 'range',
  'profit-loss': 'range',
  'cash-flow-statement': 'range',
  'day-book': 'range',
  'balance-sheet': 'at-end',
  ageing: 'at-end',
} as const;
export type SchedulableReport = keyof typeof SCHEDULABLE_REPORTS;

export class ReportScheduleDto {
  @ApiProperty({ enum: Object.keys(SCHEDULABLE_REPORTS) })
  @IsIn(Object.keys(SCHEDULABLE_REPORTS))
  resource!: SchedulableReport;

  @ApiProperty({ enum: REPORT_FREQUENCIES })
  @IsIn(REPORT_FREQUENCIES)
  frequency!: ReportFrequency;

  @ApiProperty({ enum: ACCOUNTING_EXPORT_FORMATS })
  @IsIn(ACCOUNTING_EXPORT_FORMATS)
  format!: AccountingExportFormat;
}
