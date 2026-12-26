import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  VOUCHER_LIST_STATUSES,
  type VoucherListStatus,
} from '@boilerplate/contracts';
import { IsIn, IsISO8601, IsOptional, Matches } from 'class-validator';
import { BranchFilter } from './branch-filter';
import { ListQueryDto } from '../../../core/common/query/list-query.dto';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Posted vouchers and unposted drafts in one list. */
export class VoucherListQueryDto extends ListQueryDto {
  @ApiPropertyOptional({ enum: VOUCHER_LIST_STATUSES })
  @IsOptional()
  @IsIn(VOUCHER_LIST_STATUSES)
  status?: VoucherListStatus;

  @ApiPropertyOptional({ description: 'journal, payment, receipt, ...' })
  @IsOptional()
  @Matches(/^[a-z-]{1,16}$/)
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  to?: string;

  @BranchFilter()
  branchId?: string;
}
