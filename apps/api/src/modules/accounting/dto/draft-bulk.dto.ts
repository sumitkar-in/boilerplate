import { ApiProperty } from '@nestjs/swagger';
import {
  BULK_MAX_ITEMS,
  VOUCHER_DRAFT_BULK_ACTIONS,
  type VoucherDraftBulkAction,
} from '@boilerplate/contracts';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsIn,
  IsUUID,
} from 'class-validator';

export class DraftBulkDto {
  @ApiProperty({ enum: VOUCHER_DRAFT_BULK_ACTIONS })
  @IsIn(VOUCHER_DRAFT_BULK_ACTIONS)
  action!: VoucherDraftBulkAction;

  @ApiProperty({ type: [String], maxItems: BULK_MAX_ITEMS })
  @ArrayNotEmpty()
  @ArrayMaxSize(BULK_MAX_ITEMS)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  ids!: string[];
}
