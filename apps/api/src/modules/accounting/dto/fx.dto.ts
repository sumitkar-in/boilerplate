import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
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
