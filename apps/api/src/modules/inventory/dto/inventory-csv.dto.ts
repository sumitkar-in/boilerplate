import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  INVENTORY_CSV_LIMITS,
  INVENTORY_CSV_RESOURCES,
  type InventoryCsvResource,
} from '../jobs/inventory-csv.types';

export class ExportInventoryCsvDto {
  @ApiProperty({ enum: INVENTORY_CSV_RESOURCES })
  @IsIn(INVENTORY_CSV_RESOURCES)
  resource!: InventoryCsvResource;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  query?: Record<string, unknown>;
}

export class ImportInventoryCsvDto {
  @ApiProperty({ enum: ['categories', 'items', 'opening-stock'] })
  @IsIn(['categories', 'items', 'opening-stock'])
  resource!: InventoryCsvResource;

  @ApiProperty()
  @IsString()
  @MaxLength(INVENTORY_CSV_LIMITS.maxCsvChars)
  csv!: string;
}
