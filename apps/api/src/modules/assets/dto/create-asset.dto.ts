import {
  ASSET_CONDITIONS,
  ASSET_OWNERSHIP_TYPES,
  ASSET_TYPES,
  type AssetCondition,
  type AssetOwnershipType,
  type AssetType,
} from '@boilerplate/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { IsMoneyMinor } from '../../../core/money';

export class CreateAssetDto {
  @ApiPropertyOptional({
    description:
      'Optional when auto-generate Asset ID is enabled in assets settings.',
    example: 'ASCH000115',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  assetNo?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional({ enum: ASSET_TYPES, default: 'tangible_fixed' })
  @IsOptional()
  @IsIn(ASSET_TYPES)
  assetType?: AssetType;

  @ApiProperty()
  @IsUUID()
  categoryId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  subCategoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  zoneId?: string;

  @ApiPropertyOptional({ default: 'nos', example: 'nos' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(16)
  uomCode?: string;

  @ApiPropertyOptional({ enum: ASSET_CONDITIONS, default: 'excellent' })
  @IsOptional()
  @IsIn(ASSET_CONDITIONS)
  condition?: AssetCondition;

  @ApiPropertyOptional({ enum: ASSET_OWNERSHIP_TYPES, default: 'owned' })
  @IsOptional()
  @IsIn(ASSET_OWNERSHIP_TYPES)
  ownershipType?: AssetOwnershipType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  brand?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  model?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  serialNumber?: string;

  @ApiPropertyOptional({ example: '2028-04-01' })
  @IsOptional()
  @IsDateString({ strict: true })
  warrantyExpiryDate?: string;

  @ApiPropertyOptional({
    description: 'Employee UUID from the employees module.',
  })
  @IsOptional()
  @IsUUID()
  custodianEmployeeId?: string;

  @ApiPropertyOptional({ example: '12.9279' })
  @IsOptional()
  @IsLatitude()
  latitude?: string;

  @ApiPropertyOptional({ example: '77.6762' })
  @IsOptional()
  @IsLongitude()
  longitude?: string;

  @ApiPropertyOptional({ maxLength: 250 })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  description?: string;

  @ApiProperty({ example: '2026-04-01' })
  @IsDateString({ strict: true })
  purchaseDate!: string;

  @ApiPropertyOptional({
    description: 'Purchase price in minor units; defaults to costMinor.',
  })
  @IsOptional()
  @IsMoneyMinor()
  purchasePriceMinor?: string;

  @ApiProperty({
    description: 'Capitalization price / cost in minor units, as a string.',
  })
  @IsMoneyMinor()
  costMinor!: string;

  @ApiPropertyOptional({
    description:
      'Optional capitalization date; if provided, asset can be capitalised on this date.',
    example: '2026-04-01',
  })
  @IsOptional()
  @IsDateString({ strict: true })
  startDate?: string;

  @ApiPropertyOptional({
    description: 'Vendor party UUID from the accounting module.',
  })
  @IsOptional()
  @IsUUID()
  vendorPartyId?: string;

  @ApiPropertyOptional({ example: 'PO-2026-001' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  purchaseOrderNo?: string;

  @ApiPropertyOptional({ example: 'INV-001' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  invoiceNo?: string;

  @ApiPropertyOptional({ example: '2026-04-01' })
  @IsOptional()
  @IsDateString({ strict: true })
  invoiceDate?: string;

  @ApiPropertyOptional({
    description:
      'Salvage in minor units; defaults to the category share of the cost.',
  })
  @IsOptional()
  @IsMoneyMinor()
  salvageMinor?: string;

  @ApiPropertyOptional({
    description:
      'Opening accumulated depreciation in minor units (editable on draft assets).',
  })
  @IsOptional()
  @IsMoneyMinor()
  depreciatedMinor?: string;

  @ApiPropertyOptional({ enum: ['slm', 'wdv'] })
  @IsOptional()
  @IsIn(['slm', 'wdv'])
  method?: 'slm' | 'wdv';

  @ApiPropertyOptional({
    description: 'Useful life in months (overrides category default).',
    example: 120,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  lifeMonths?: number;

  @ApiPropertyOptional({
    description: 'WDV yearly rate in basis points (1..10000).',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  rateBp?: number;
}
