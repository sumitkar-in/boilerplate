import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { IsCurrencyCode, IsMoneyMinor } from '../../../core/money';

/** The most lines of one stock document; a larger count is split into several. */
export const MAX_STOCK_LINES = 500;
const QUANTITY = /^-?\d{1,12}(\.\d{1,4})?$/;

/** A lot being received: its number, and the details kept with it. */
export class LotInputDto {
  @ApiProperty({ description: 'Batch number, serial number or IMEI.' })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  lotNo!: string;

  @ApiPropertyOptional({ description: 'Second IMEI of a dual SIM phone.' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  imei2?: string;

  @ApiPropertyOptional({ example: '2027-06-30' })
  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @ApiPropertyOptional({ example: '2026-06-30' })
  @IsOptional()
  @IsDateString()
  mfgDate?: string;

  @ApiPropertyOptional({ description: 'Sale price of one unit, minor units.' })
  @IsOptional()
  @IsMoneyMinor()
  salePriceMinor?: string;

  @ApiPropertyOptional({
    description: 'Values of the tenant-defined lot fields, by code.',
  })
  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown>;
}

export class StockLineDto {
  @ApiProperty()
  @IsUUID()
  itemId!: string;

  @ApiProperty()
  @IsUUID()
  warehouseId!: string;

  @ApiProperty({
    example: '2.500',
    description:
      'Decimal quantity in the base unit. Negative only on an adjustment (a loss).',
  })
  @Matches(QUANTITY)
  quantity!: string;

  @ApiPropertyOptional({
    description: 'Cost of one unit in minor units, for stock coming in.',
  })
  @IsOptional()
  @IsMoneyMinor()
  unitCostMinor?: string;

  @ApiPropertyOptional({
    description:
      'An existing lot of a tracked item: needed for stock going out.',
  })
  @IsOptional()
  @IsUUID()
  lotId?: string;

  @ApiPropertyOptional({
    type: LotInputDto,
    description:
      'A new or topped-up lot of a tracked item, for stock coming in.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => LotInputDto)
  lot?: LotInputDto;
}

export class StockDocumentDto {
  @ApiProperty({ example: '2026-12-13' })
  @IsDateString()
  documentDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  narration?: string;

  @ApiPropertyOptional({
    description: 'Needed until the first valued document fixes the currency.',
  })
  @IsOptional()
  @IsCurrencyCode()
  currency?: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  idempotencyKey!: string;

  @ApiProperty({ type: [StockLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_STOCK_LINES)
  @ValidateNested({ each: true })
  @Type(() => StockLineDto)
  lines!: StockLineDto[];
}

export class ReverseStockDocumentDto {
  @ApiProperty()
  @IsDateString()
  documentDate!: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  idempotencyKey!: string;
}

export class CreateCountSheetDto {
  @ApiProperty()
  @IsUUID()
  warehouseId!: string;

  @ApiProperty()
  @IsDateString()
  sheetDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  narration?: string;

  @ApiPropertyOptional({
    description: 'Items to count besides those the books show in stock.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_STOCK_LINES)
  @IsUUID('all', { each: true })
  itemIds?: string[];
}

export class CountLotDto {
  @ApiProperty()
  @IsUUID()
  lotId!: string;

  @ApiProperty({ example: '1' })
  @Matches(/^\d{1,12}(\.\d{1,4})?$/)
  countedQty!: string;
}

export class CountLineDto {
  @ApiProperty()
  @IsUUID()
  itemId!: string;

  @ApiProperty({ nullable: true })
  @IsOptional()
  @Matches(/^\d{1,12}(\.\d{1,4})?$/)
  countedQty?: string | null;

  @ApiPropertyOptional({
    type: [CountLotDto],
    description:
      'For a tracked item: what was found, by lot. A lot of the sheet left out counts as nil. Send null countedQty for "not counted".',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_STOCK_LINES)
  @ValidateNested({ each: true })
  @Type(() => CountLotDto)
  lots?: CountLotDto[];
}

export class CountLinesDto {
  @ApiProperty({ type: [CountLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_STOCK_LINES)
  @ValidateNested({ each: true })
  @Type(() => CountLineDto)
  lines!: CountLineDto[];
}
