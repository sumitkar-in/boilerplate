import type { AccountingImportResource } from '../jobs/accounting-csv.types';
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
  ACCOUNTING_CSV_IMPORTABLE,
  ACCOUNTING_CSV_LIMITS,
  ACCOUNTING_CSV_RESOURCES,
  ACCOUNTING_EXPORT_FORMATS,
  ACCOUNTING_REPORT_RESOURCES,
  type AccountingCsvResource,
  type AccountingExportFormat,
  type AccountingExportResource,
} from '../jobs/accounting-csv.types';

export class ExportAccountingCsvDto {
  @ApiProperty({
    enum: [...ACCOUNTING_CSV_RESOURCES, ...ACCOUNTING_REPORT_RESOURCES],
  })
  @IsIn([...ACCOUNTING_CSV_RESOURCES, ...ACCOUNTING_REPORT_RESOURCES])
  resource!: AccountingExportResource;

  @ApiProperty({ required: false, enum: ACCOUNTING_EXPORT_FORMATS })
  @IsOptional()
  @IsIn([...ACCOUNTING_EXPORT_FORMATS])
  format?: AccountingExportFormat;

  @ApiProperty({
    required: false,
    description:
      'The list query (search, filters, registrationType) applied to the export',
  })
  @IsOptional()
  @IsObject()
  query?: Record<string, unknown>;
}

export class ImportAccountingCsvDto {
  @ApiProperty({ enum: ACCOUNTING_CSV_IMPORTABLE })
  @IsIn([...ACCOUNTING_CSV_IMPORTABLE])
  resource!: AccountingImportResource;

  @ApiProperty({ description: 'Raw CSV text. First row is the header row.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(ACCOUNTING_CSV_LIMITS.maxCsvChars)
  csv!: string;
}

export class ImportAccountingFileDto {
  @ApiProperty({ enum: ACCOUNTING_CSV_IMPORTABLE })
  @IsIn([...ACCOUNTING_CSV_IMPORTABLE])
  resource!: AccountingImportResource;
}
