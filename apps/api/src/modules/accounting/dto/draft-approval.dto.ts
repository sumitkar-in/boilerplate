import { ApiProperty } from '@nestjs/swagger';
import {
  VOUCHER_DRAFT_KINDS,
  type VoucherDraftKind,
} from '@boilerplate/contracts';
import { ArrayUnique, IsArray, IsIn } from 'class-validator';

export class DraftApprovalDto {
  @ApiProperty({ enum: VOUCHER_DRAFT_KINDS, isArray: true })
  @IsArray()
  @ArrayUnique()
  @IsIn(VOUCHER_DRAFT_KINDS, { each: true })
  kinds!: VoucherDraftKind[];
}
