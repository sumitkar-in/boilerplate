import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import {
  ITEM_KINDS,
  ITEM_TRACKING,
  type ItemKind,
  type ItemTracking,
} from '@boilerplate/contracts';
import { IsMoneyMinor } from '../../../core/money';
import { ItemConversionDto } from './create-item.dto';
import { Code, IfSent, Name } from './fields';

export class UpdateItemDto {
  @ApiPropertyOptional()
  @IfSent()
  @Code(64)
  sku?: string;

  @ApiPropertyOptional()
  @IfSent()
  @Name(255)
  name?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  alias?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  barcode?: string | null;

  @ApiPropertyOptional({ enum: ITEM_KINDS })
  @IfSent()
  @IsIn(ITEM_KINDS)
  kind?: ItemKind;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiPropertyOptional()
  @IfSent()
  @IsUUID()
  baseUomId?: string;

  @ApiPropertyOptional()
  @IfSent()
  @IsBoolean()
  isStocked?: boolean;

  @ApiPropertyOptional()
  @IfSent()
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
