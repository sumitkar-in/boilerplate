import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  VOUCHER_DRAFT_STATUSES,
  type VoucherDraftStatus,
} from '@boilerplate/contracts';
import { IsIn, IsISO8601, IsOptional } from 'class-validator';
import { ListQueryDto } from '../../../core/common/query/list-query.dto';

export class EntryQueryDto extends ListQueryDto {
  @ApiPropertyOptional({ enum: VOUCHER_DRAFT_STATUSES })
  @IsOptional()
  @IsIn(VOUCHER_DRAFT_STATUSES)
  status?: VoucherDraftStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  to?: string;
}
