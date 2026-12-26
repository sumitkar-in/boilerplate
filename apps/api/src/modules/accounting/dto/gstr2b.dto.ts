import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ACCOUNTING_CSV_LIMITS } from '../jobs/accounting-csv.types';

const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
const GSTIN = /^\d{2}[A-Z0-9]{13}$/;

export class Gstr2bQueryDto {
  @ApiProperty({ description: 'Return month, YYYY-MM.' })
  @Matches(PERIOD)
  period!: string;

  @ApiPropertyOptional({ description: "Defaults to the company's GSTIN." })
  @IsOptional()
  @Matches(GSTIN)
  gstin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['matched', 'mismatched', 'only_books', 'only_2b'])
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}

export class Gstr2bImportDto {
  @ApiProperty()
  @Matches(PERIOD)
  period!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(GSTIN)
  gstin?: string;

  @ApiPropertyOptional({ description: 'CSV text; give this or xlsx.' })
  @IsOptional()
  @IsString()
  @MaxLength(ACCOUNTING_CSV_LIMITS.maxCsvChars)
  csv?: string;

  @ApiPropertyOptional({ description: 'An .xlsx file in base64.' })
  @IsOptional()
  @IsString()
  @MaxLength(ACCOUNTING_CSV_LIMITS.maxCsvChars)
  xlsx?: string;
}
