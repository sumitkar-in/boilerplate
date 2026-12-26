import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsISO8601,
  IsOptional,
  IsUUID,
  Matches,
  ValidateNested,
} from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Structural bound on one request, not a business limit. */
const MAX_LINES = 500;

export class PaymentBatchLineDto {
  @ApiProperty()
  @IsUUID()
  billId!: string;

  @ApiProperty({ description: 'Minor units, up to what is still owed.' })
  @Matches(/^[1-9]\d{0,17}$/)
  amountMinor!: string;
}

export class CreatePaymentBatchDto {
  @ApiProperty({ example: '2026-06-30' })
  @IsISO8601({ strict: true })
  @Matches(DATE)
  plannedDate!: string;

  @ApiProperty({ description: 'The cash or bank ledger paid from.' })
  @IsUUID()
  moneyLedgerId!: string;

  @ApiProperty({ type: [PaymentBatchLineDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(MAX_LINES)
  @ArrayUnique((l: PaymentBatchLineDto) => l.billId)
  @ValidateNested({ each: true })
  @Type(() => PaymentBatchLineDto)
  lines!: PaymentBatchLineDto[];
}

export class ConfirmPaymentBatchDto {
  @ApiProperty({ example: '2026-06-30' })
  @IsISO8601({ strict: true })
  @Matches(DATE)
  paidOn!: string;

  @ApiPropertyOptional({
    description: 'Lines the bank did not pay; nothing is posted for them.',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_LINES)
  @IsUUID(undefined, { each: true })
  failedLineIds?: string[];
}
