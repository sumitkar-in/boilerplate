import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsDefined,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import {
  REPORT_FREQUENCIES,
  type ReportFrequency,
} from '../domain/report-schedule';

export const REPORT_GROUPS = {
  sales: ['day', 'week', 'month', 'product', 'category', 'customer', 'branch'],
  purchases: [
    'day',
    'week',
    'month',
    'product',
    'category',
    'supplier',
    'branch',
  ],
  payments: ['mode'],
  tax: ['rate'],
} as const;
export type ReportKind = keyof typeof REPORT_GROUPS;
export const REPORT_FORMATS = ['csv', 'xlsx', 'pdf'] as const;
export const REPORT_MEASURES = [
  'documents',
  'quantity',
  'net',
  'tax',
  'total',
  'cost',
  'margin',
] as const;

/** A comma-separated list of names, as a query string carries it. */
const LIST = /^[a-z]+(,[a-z]+)*$/;

/** Everything a report is made of but its dates: what a saved report keeps. */
export class ReportDefinitionDto {
  @ApiProperty({ enum: Object.keys(REPORT_GROUPS) })
  @IsIn(Object.keys(REPORT_GROUPS))
  kind!: ReportKind;

  @ApiPropertyOptional({ example: 'month,product' })
  @IsOptional()
  @Matches(LIST)
  @MaxLength(100)
  groupBy?: string;

  @ApiPropertyOptional({ example: 'quantity,total' })
  @IsOptional()
  @Matches(LIST)
  @MaxLength(100)
  measures?: string;

  @ApiPropertyOptional({ description: 'Keeps rows whose names contain this.' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  match?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class ReportQueryDto extends ReportDefinitionDto {
  @ApiProperty({ example: '2026-12-01' })
  @IsDateString()
  from!: string;

  @ApiProperty({ example: '2026-12-31' })
  @IsDateString()
  to!: string;
}

export class ReportExportDto extends ReportQueryDto {
  @ApiProperty({ enum: REPORT_FORMATS })
  @IsIn(REPORT_FORMATS)
  format!: (typeof REPORT_FORMATS)[number];
}

export class SaveReportDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;

  @ApiProperty({ type: ReportDefinitionDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => ReportDefinitionDto)
  definition!: ReportDefinitionDto;
}

export class ScheduleReportDto {
  @ApiProperty()
  @IsUUID()
  reportId!: string;

  @ApiProperty({ enum: REPORT_FREQUENCIES })
  @IsIn(REPORT_FREQUENCIES)
  frequency!: ReportFrequency;

  @ApiProperty({ enum: REPORT_FORMATS })
  @IsIn(REPORT_FORMATS)
  format!: (typeof REPORT_FORMATS)[number];
}

export class OverviewQueryDto {
  @ApiProperty({ description: "The reader's own calendar day." })
  @IsDateString()
  date!: string;
}
