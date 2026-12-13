import { ApiProperty } from '@nestjs/swagger';
import {
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  CRM_CSV_EXPORT_RESOURCES,
  CRM_CSV_IMPORT_RESOURCES,
  type CrmCsvExportResource,
  type CrmCsvImportResource,
} from '../jobs/crm-csv.types';

const MAX_CSV_LENGTH = 20 * 1024 * 1024;

export class ExportCrmCsvDto {
  @ApiProperty({ enum: CRM_CSV_EXPORT_RESOURCES })
  @IsIn([...CRM_CSV_EXPORT_RESOURCES])
  resource!: CrmCsvExportResource;

  @ApiProperty({
    required: false,
    description: 'ListQueryDto search/filters applied to the export',
  })
  @IsOptional()
  @IsObject()
  query?: Record<string, unknown>;
}

export class ImportCrmCsvDto {
  @ApiProperty({ enum: CRM_CSV_IMPORT_RESOURCES })
  @IsIn([...CRM_CSV_IMPORT_RESOURCES])
  resource!: CrmCsvImportResource;

  @ApiProperty({ description: 'Raw CSV text. First row is the header row.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_CSV_LENGTH)
  csv!: string;
}
