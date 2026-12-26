import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { SettleBillDto } from './bill-settle.dto';

export class AdvancePaymentDto extends SettleBillDto {
  @ApiProperty()
  @IsUUID()
  partyId!: string;

  @ApiProperty({ description: 'The TDS section the payment falls under.' })
  @IsString()
  @MaxLength(32)
  sectionCode!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;
}
