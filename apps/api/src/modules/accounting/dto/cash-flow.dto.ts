import { ApiProperty } from '@nestjs/swagger';
import { CASH_FLOW_CLASSES, type CashFlowClass } from '@boilerplate/contracts';
import { IsIn, IsUUID, ValidateIf } from 'class-validator';

export class CashFlowClassDto {
  @ApiProperty()
  @IsUUID()
  groupId!: string;

  @ApiProperty({
    enum: CASH_FLOW_CLASSES,
    nullable: true,
    description: "Null inherits the parent group's class.",
  })
  @ValidateIf((_, v) => v !== null)
  @IsIn([...CASH_FLOW_CLASSES])
  cashFlowClass!: CashFlowClass | null;
}
