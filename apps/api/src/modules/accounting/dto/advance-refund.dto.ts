import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsUUID, Min } from 'class-validator';
import { SettleBillDto } from './bill-settle.dto';

export class RefundAdvanceDto extends SettleBillDto {
  @ApiProperty({
    description: 'The payment or receipt that holds the advance.',
  })
  @IsUUID()
  voucherId!: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  lineNo!: number;
}
