import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A receipt against a customer's bill, or a payment of a supplier's. */
export class SettleBillDto {
  @ApiProperty({ example: '2026-06-10' })
  @IsISO8601({ strict: true })
  @Matches(DATE)
  date!: string;

  @ApiProperty({ description: 'Minor units, up to what is still owed.' })
  @Matches(/^[1-9]\d{0,17}$/)
  amountMinor!: string;

  @ApiProperty({
    description: 'The cash or bank ledger the money moved through.',
  })
  @IsUUID()
  moneyLedgerId!: string;

  @ApiPropertyOptional({ description: 'Cheque or transfer reference.' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  reference?: string;

  @ApiProperty()
  @IsString()
  @Matches(/^[A-Za-z0-9._:-]{8,100}$/)
  idempotencyKey!: string;
}
