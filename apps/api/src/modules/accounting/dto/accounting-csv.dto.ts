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
  type AccountingCsvResource,
} from '../jobs/accounting-csv.types';

export class ExportAccountingCsvDto {
  @ApiProperty({ enum: ACCOUNTING_CSV_RESOURCES })
  @IsIn([...ACCOUNTING_CSV_RESOURCES])
  resource!: AccountingCsvResource;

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
  resource!: AccountingCsvResource;

  @ApiProperty({ description: 'Raw CSV text. First row is the header row.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(ACCOUNTING_CSV_LIMITS.maxCsvChars)
  csv!: string;
}
