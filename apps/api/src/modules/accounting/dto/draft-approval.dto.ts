import { ApiProperty } from '@nestjs/swagger';
import { APPROVAL_KINDS, type ApprovalKind } from '@boilerplate/contracts';
import { ArrayUnique, IsArray, IsIn } from 'class-validator';

export class DraftApprovalDto {
  @ApiProperty({ enum: APPROVAL_KINDS, isArray: true })
  @IsArray()
  @ArrayUnique()
  @IsIn(APPROVAL_KINDS, { each: true })
  kinds!: ApprovalKind[];
}
