import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsBoolean,
  IsIn,
  IsISO4217CurrencyCode,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { RATE_PATTERN } from '../domain/fx';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MINOR = /^[1-9]\d{0,17}$/;

export class ClosingRateDto {
  @ApiProperty({ example: 'USD' })
  @IsISO4217CurrencyCode()
  currency!: string;

  @ApiProperty({ example: '84.25' })
  @Matches(RATE_PATTERN)
  rate!: string;
}

export class FxRevalueDto {
  @ApiProperty({ example: '2027-03-31' })
  @IsISO8601({ strict: true })
  @Matches(DAY)
  asOf!: string;

  @ApiProperty({
    type: [ClosingRateDto],
    description: 'The rate on that day of each currency with an open bill.',
  })
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ClosingRateDto)
  rates!: ClosingRateDto[];
}

export class FxRevalueBookDto extends FxRevalueDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  idempotencyKey!: string;
}

export class FxItemDto {
  @ApiProperty()
  @IsUUID()
  ledgerId!: string;

  @ApiProperty({ description: 'In minor units of the foreign currency.' })
  @Matches(MINOR)
  foreignMinor!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  narration?: string;

  @ApiPropertyOptional({
    description:
      'For an import, with reverse charge. An export under a letter of undertaking bears no tax.',
  })
  @IsOptional()
  @IsUUID()
  taxCodeId?: string;

  @ApiPropertyOptional({ description: 'HSN or SAC code, for tax returns.' })
  @IsOptional()
  @Matches(/^[0-9]{2,8}$/)
  hsnCode?: string;

  @ApiPropertyOptional({ example: 'NOS' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  unitCode?: string;

  @ApiPropertyOptional({ example: '2.5' })
  @IsOptional()
  @Matches(/^\d{1,14}(\.\d{1,4})?$/)
  quantity?: string;
}

class FxBaseDto {
  @ApiProperty({ example: '2026-06-02' })
  @IsISO8601({ strict: true })
  @Matches(DAY)
  date!: string;

  @ApiProperty({ description: 'Base units for one foreign unit.' })
  @Matches(RATE_PATTERN)
  rate!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  idempotencyKey!: string;
}

export class FxInvoiceDto extends FxBaseDto {
  @ApiProperty({ enum: ['sales', 'purchase'] })
  @IsIn(['sales', 'purchase'])
  kind!: 'sales' | 'purchase';

  @ApiProperty()
  @IsUUID()
  partyId!: string;

  @ApiProperty({ example: 'USD' })
  @IsISO4217CurrencyCode()
  currency!: string;

  @ApiPropertyOptional({ description: "The vendor's invoice number." })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  billNo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DAY)
  dueDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  narration?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({
    description:
      'An import on which we pay the tax ourselves: the supplier is owed the items only.',
  })
  @IsOptional()
  @IsBoolean()
  reverseCharge?: boolean;

  @ApiProperty({ type: [FxItemDto] })
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => FxItemDto)
  items!: FxItemDto[];
}

export class FxSettleDto extends FxBaseDto {
  @ApiProperty({ description: 'Cash or bank ledger the money moved through.' })
  @IsUUID()
  ledgerId!: string;

  @ApiProperty({
    description: 'Amount paid, in minor units of the bill currency.',
  })
  @Matches(MINOR)
  foreignMinor!: string;
}
