import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  VOUCHER_DRAFT_STATUSES,
  type VoucherDraftStatus,
} from '@boilerplate/contracts';
import { IsIn, IsOptional } from 'class-validator';
import { ListQueryDto } from '../../../core/common/query/list-query.dto';

export class EntryQueryDto extends ListQueryDto {
  @ApiPropertyOptional({ enum: VOUCHER_DRAFT_STATUSES })
  @IsOptional()
  @IsIn(VOUCHER_DRAFT_STATUSES)
  status?: VoucherDraftStatus;
}
