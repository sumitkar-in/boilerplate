import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';

export const GST_REPORTS = [
  'sales-register',
  'purchase-register',
  'gstr1',
  'gstr3b',
] as const;
export type GstReport = (typeof GST_REPORTS)[number];

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class GstReportDto {
  @ApiProperty({ enum: GST_REPORTS })
  @IsIn([...GST_REPORTS])
  report!: GstReport;

  @ApiProperty({ example: '2026-11-01' })
  @IsISO8601({ strict: true })
  @Matches(DATE)
  from!: string;

  @ApiProperty({ example: '2026-11-30' })
  @IsISO8601({ strict: true })
  @Matches(DATE)
  to!: string;

  @ApiPropertyOptional({
    description: "Our registration; the company's when not given.",
  })
  @IsOptional()
  @Matches(/^[0-9A-Za-z]{15}$/)
  gstin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number = 50;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number = 0;
}
