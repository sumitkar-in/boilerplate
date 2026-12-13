import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { IsMoneyMinor } from '../../../core/money';

export class BankOpeningDto {
  @ApiProperty({ example: '2026-04-01' })
  @IsDateString({ strict: true })
  date!: string;

  @ApiProperty({ enum: ['debit', 'credit'], description: 'credit: overdrawn.' })
  @IsIn(['debit', 'credit'])
  side!: 'debit' | 'credit';

  @ApiProperty({ description: 'Minor units, positive.' })
  @IsMoneyMinor()
  amountMinor!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  idempotencyKey!: string;
}
