import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  SERIES_RESET_POLICIES,
  type SeriesResetPolicy,
} from '@boilerplate/contracts';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateSeriesDto {
  @ApiProperty()
  @IsUUID()
  voucherTypeId!: string;

  @ApiProperty({ example: 'JV-HQ', description: 'Unique, case-insensitive.' })
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/)
  code!: string;

  @ApiProperty({ example: 'Journal, head office' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional({
    example: 'JV/{PERIOD}/',
    description:
      'Letters, digits, / . _ - and {PERIOD}; required when the series resets.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  prefixTemplate?: string;

  @ApiPropertyOptional({ example: 5, minimum: 0, maximum: 12 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(12)
  padding?: number;

  @ApiPropertyOptional({ enum: SERIES_RESET_POLICIES })
  @IsOptional()
  @IsIn([...SERIES_RESET_POLICIES])
  resetPolicy?: SeriesResetPolicy;

  @ApiPropertyOptional({ example: 4, minimum: 1, maximum: 12 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  fiscalYearStartMonth?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
