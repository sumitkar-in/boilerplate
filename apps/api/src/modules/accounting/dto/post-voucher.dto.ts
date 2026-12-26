import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CURRENCY_EXPONENTS } from '@boilerplate/contracts';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { MAX_ALLOCATIONS_PER_LINE } from '../domain/cost-centre';
import { MAX_LINES } from '../domain/voucher';

/** Positive integer minor units as a string: no sign, no decimals, no leading zero, at most 19 digits. */
export const MINOR_UNITS = /^[1-9]\d{0,18}$/;

export class BillBlockDto {
  @ApiProperty({
    example: 'INV-2026-001',
    description: 'Unique per party and direction, case-insensitive.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  billNo!: string;

  @ApiPropertyOptional({
    example: '2026-07-01',
    description: 'Defaults to the voucher date (due on receipt).',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dueDate?: string;
}

export class CostCentreShareDto {
  @ApiProperty()
  @IsUUID()
  costCentreId!: string;

  @ApiProperty({ example: '250000' })
  @IsString()
  @Matches(MINOR_UNITS)
  minor!: string;
}

export class VoucherLineDto {
  @ApiProperty()
  @IsUUID()
  ledgerId!: string;

  @ApiProperty({ enum: ['debit', 'credit'] })
  @IsIn(['debit', 'credit'])
  side!: 'debit' | 'credit';

  @ApiProperty({
    example: '250000',
    description: 'Positive integer minor units (paise, cents).',
  })
  @IsString()
  @Matches(MINOR_UNITS)
  minor!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  narration?: string;

  @ApiPropertyOptional({
    type: BillBlockDto,
    description:
      "Makes this line a bill: a debit to a customer's receivable ledger or a credit to a vendor's payable ledger. The party, amount and bill date come from the line.",
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => BillBlockDto)
  bill?: BillBlockDto;

  @ApiPropertyOptional({
    type: [CostCentreShareDto],
    description:
      'Splits the line over cost centres; the amounts add up to the line amount.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ALLOCATIONS_PER_LINE)
  @ValidateNested({ each: true })
  @Type(() => CostCentreShareDto)
  costCentres?: CostCentreShareDto[];
}

export class PostVoucherDto {
  @ApiProperty()
  @IsUUID()
  voucherTypeId!: string;

  @ApiPropertyOptional({
    description: 'Defaults to the default series of the voucher type.',
  })
  @IsOptional()
  @IsUUID()
  seriesId?: string;

  @ApiProperty({ example: '2026-06-01', description: 'YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  voucherDate!: string;

  @ApiProperty({
    example: 'INR',
    description: 'Must equal the base currency of the books.',
  })
  @IsIn(Object.keys(CURRENCY_EXPONENTS))
  currency!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  narration?: string;

  @ApiPropertyOptional({
    description: "The business's own reference, such as a bill or file number.",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  reference?: string;

  @ApiPropertyOptional({ description: 'Cheque or transfer number.' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  instrumentNo?: string;

  @ApiPropertyOptional({ description: 'Date on the cheque.' })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  instrumentDate?: string;

  @ApiPropertyOptional({
    description: 'Optional branch (core/org). Must exist and be active.',
  })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiProperty({ type: [VoucherLineDto] })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => VoucherLineDto)
  lines!: VoucherLineDto[];

  @ApiProperty({
    example: 'b3a9c2f0-7b1e-4c1c-9d54-0f6f8f0f1a11',
    description:
      'Client-generated; a retry with the same key never posts twice.',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(/^[A-Za-z0-9._:-]+$/)
  idempotencyKey!: string;
}

export class ReverseVoucherDto {
  @ApiPropertyOptional({
    example: '2026-06-02',
    description: 'Defaults to today.',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  voucherDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  narration?: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(/^[A-Za-z0-9._:-]+$/)
  idempotencyKey!: string;
}

export class SetBaseCurrencyDto {
  @ApiProperty({ example: 'INR' })
  @IsIn(Object.keys(CURRENCY_EXPONENTS))
  currency!: string;
}
