import { ApiProperty } from '@nestjs/swagger';
import {
  IsInt,
  IsISO8601,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class RequestYearCloseDto {
  @ApiProperty({
    example: '2026-03-31',
    description: 'The last day of the fiscal year to close.',
  })
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  yearEnd!: string;
}

export class ReopenYearDto {
  @ApiProperty({
    description: 'Why the year is reopened; kept in the audit trail.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}

export class SetFiscalYearDto {
  @ApiProperty({
    example: 4,
    description: 'The month the fiscal year starts in (1 to 12).',
  })
  @IsInt()
  @Min(1)
  @Max(12)
  startMonth!: number;
}
