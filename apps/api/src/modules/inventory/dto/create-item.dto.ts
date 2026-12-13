import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  ITEM_KINDS,
  ITEM_TRACKING,
  type ItemKind,
  type ItemTracking,
} from '@boilerplate/contracts';
import { IsMoneyMinor } from '../../../core/money';
import { Code, Name } from './fields';

export class CreateItemDto {
  @ApiPropertyOptional({ description: 'Generated when left out.' })
  @IsOptional()
  @Code(64)
  sku?: string;

  @ApiProperty()
  @Name(255)
  name!: string;

  @ApiPropertyOptional({
    description: 'A second name to search by.',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  alias?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  barcode?: string | null;

  @ApiProperty({ enum: ITEM_KINDS })
  @IsIn(ITEM_KINDS)
  kind!: ItemKind;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiProperty()
  @IsUUID()
  baseUomId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isStocked?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'Default purchase price of one unit, minor units of the inventory currency.',
  })
  @IsOptional()
  @IsMoneyMinor()
  purchasePriceMinor?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'Default sale price of one unit, minor units of the inventory currency.',
  })
  @IsOptional()
  @IsMoneyMinor()
  salePriceMinor?: string | null;

  @ApiPropertyOptional({
    enum: ITEM_TRACKING,
    description: 'None, by batch, or one serial or IMEI number per unit.',
  })
  @IsOptional()
  @IsIn(ITEM_TRACKING)
  tracking?: ItemTracking;

  @ApiPropertyOptional({
    description: 'Every lot needs an expiry date (batch items only).',
  })
  @IsOptional()
  @IsBoolean()
  hasExpiry?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  hsnCodeId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsMoneyMinor()
  reorderLevel?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsMoneyMinor()
  reorderQty?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  taxCodeId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  priceIncludesTax?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ItemConversionDto)
  conversion?: ItemConversionDto | null;
}

export class ItemConversionDto {
  @ApiProperty()
  @IsUUID()
  fromUomId!: string;

  @ApiProperty()
  @IsUUID()
  toUomId!: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  numerator!: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  denominator!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;
}
