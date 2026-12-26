import { VOUCHER_KINDS, type VoucherKind } from '@boilerplate/contracts';
import {
  COLUMN_INTERVALS,
  type ColumnInterval,
} from '../domain/period-columns';
import { BranchFilter } from './branch-filter';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsISO8601,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class BalanceSheetQueryDto {
  @BranchFilter()
  branchId?: string;

  @ApiPropertyOptional({
    example: '2027-03-31',
    description:
      'Balance sheet as of this day, YYYY-MM-DD. Omit for everything up to now.',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  asOf?: string;
}

export class DateRangeDto {
  @ApiPropertyOptional({
    example: '2026-04-01',
    description: 'First day, YYYY-MM-DD. Omit for the beginning of the books.',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  from?: string;

  @ApiPropertyOptional({
    example: '2027-03-31',
    description: 'Last day, YYYY-MM-DD. Omit for everything up to now.',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  to?: string;
}

export class PageDto extends DateRangeDto {
  @ApiPropertyOptional({ default: 100, maximum: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number = 100;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

/** The by-branch reports show every branch as a column, so they take a date range and no branch filter. */
export class ByBranchQueryDto extends DateRangeDto {
  @ApiPropertyOptional({ enum: ['branch', 'company'] })
  @IsOptional()
  @IsIn(['branch', 'company'])
  by?: 'branch' | 'company';
}

export const DAY_BOOK_GROUPS = ['type', 'date', 'month'] as const;

export class DayBookQueryDto extends PageDto {
  @BranchFilter()
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  voucherTypeId?: string;

  @ApiPropertyOptional({ enum: VOUCHER_KINDS })
  @IsOptional()
  @IsIn(VOUCHER_KINDS)
  kind?: VoucherKind;

  @ApiPropertyOptional({ enum: DAY_BOOK_GROUPS })
  @IsOptional()
  @IsIn(DAY_BOOK_GROUPS)
  groupBy?: (typeof DAY_BOOK_GROUPS)[number];
}

export const BOOKS = ['cash', 'bank'] as const;

export class BookQueryDto {
  @ApiProperty({ enum: BOOKS })
  @IsIn(BOOKS)
  kind!: (typeof BOOKS)[number];
}

export class LedgerReportQueryDto extends PageDto {
  @BranchFilter()
  branchId?: string;

  @ApiPropertyOptional({ description: 'The ledger to report on.' })
  @IsUUID()
  ledgerId!: string;

  @ApiPropertyOptional({
    description:
      'Only the amounts allocated to this cost centre or one beneath it.',
  })
  @IsOptional()
  @IsUUID()
  costCentreId?: string;

  // Row filters. They narrow what is listed; balances are always of the whole ledger.
  @ApiPropertyOptional({ description: 'journal, payment, receipt, ...' })
  @IsOptional()
  @Matches(/^[a-z-]{1,16}$/)
  kind?: string;

  @ApiPropertyOptional({ description: 'Part of a number or reference.' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  find?: string;

  @ApiPropertyOptional({ enum: ['debit', 'credit'] })
  @IsOptional()
  @IsIn(['debit', 'credit'])
  side?: 'debit' | 'credit';

  @ApiPropertyOptional({
    description: "'hide' leaves out reversed vouchers and their reversals.",
  })
  @IsOptional()
  @IsIn(['hide', 'show'])
  reversed?: 'hide' | 'show';
}

export class TrialBalanceQueryDto extends DateRangeDto {
  @BranchFilter()
  branchId?: string;
}

export class AgeingQueryDto {
  @BranchFilter()
  branchId?: string;

  @ApiPropertyOptional({
    enum: ['receivable', 'payable'],
    default: 'receivable',
  })
  @IsOptional()
  @IsIn(['receivable', 'payable'])
  direction?: 'receivable' | 'payable';

  @ApiPropertyOptional({
    example: '2026-09-30',
    description: 'Age bills as of this date. Defaults to today (UTC).',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  asOf?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  partyId?: string;

  @ApiPropertyOptional({
    example: '30,60,90',
    description:
      'Bucket edges in days past due: up to 6 ascending whole numbers.',
  })
  @IsOptional()
  @Matches(/^\d{1,4}(\s*,\s*\d{1,4}){0,5}$/)
  edges?: string;
}

export class ProfitLossQueryDto extends DateRangeDto {
  @BranchFilter()
  branchId?: string;

  @ApiPropertyOptional({
    description:
      'Only the amounts allocated to this cost centre or one beneath it.',
  })
  @IsOptional()
  @IsUUID()
  costCentreId?: string;
}

/** A column per cost centre, so it takes a branch but no cost centre filter. */
export class ByCostCentreQueryDto extends DateRangeDto {
  @BranchFilter()
  branchId?: string;
}

export class SectionedProfitLossQueryDto extends ProfitLossQueryDto {
  @ApiPropertyOptional({
    enum: COLUMN_INTERVALS,
    description: 'One column a period; needs from and to.',
  })
  @IsOptional()
  @IsIn([...COLUMN_INTERVALS])
  interval?: ColumnInterval;

  @ApiPropertyOptional({ enum: ['previous-year'] })
  @IsOptional()
  @IsIn(['previous-year'])
  compare?: 'previous-year';
}

/** What the trial balance can additionally be asked for. */
export class TrialBalanceOptionsDto extends TrialBalanceQueryDto {
  @ApiPropertyOptional({
    description:
      'Only the amounts allocated to this cost centre or one beneath it; such a view need not balance.',
  })
  @IsOptional()
  @IsUUID()
  costCentreId?: string;

  @ApiPropertyOptional({
    enum: ['true', 'false'],
    description: 'List ledgers with nothing in them too.',
  })
  @IsOptional()
  @IsIn(['true', 'false'])
  includeZero?: 'true' | 'false';

  @ApiPropertyOptional({
    enum: ['previous-year'],
    description: 'Needs from and to.',
  })
  @IsOptional()
  @IsIn(['previous-year'])
  compare?: 'previous-year';
}

export class BalanceSheetScheduleQueryDto extends BalanceSheetQueryDto {
  @ApiPropertyOptional({ enum: ['previous-year'], description: 'Needs asOf.' })
  @IsOptional()
  @IsIn(['previous-year'])
  compare?: 'previous-year';
}

export class CashFlowStatementQueryDto extends TrialBalanceQueryDto {
  @ApiPropertyOptional({ enum: ['indirect', 'direct'], default: 'indirect' })
  @IsOptional()
  @IsIn(['indirect', 'direct'])
  method?: 'indirect' | 'direct';

  @ApiPropertyOptional({ enum: COLUMN_INTERVALS })
  @IsOptional()
  @IsIn([...COLUMN_INTERVALS])
  interval?: ColumnInterval;

  @ApiPropertyOptional({ enum: ['previous-year'] })
  @IsOptional()
  @IsIn(['previous-year'])
  compare?: 'previous-year';
}
