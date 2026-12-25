import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PUNCH_SELF_SOURCES } from '@boilerplate/contracts';

export class SelfPunchDto {
  @ApiPropertyOptional({ enum: PUNCH_SELF_SOURCES })
  @IsOptional()
  @IsIn(PUNCH_SELF_SOURCES)
  source?: (typeof PUNCH_SELF_SOURCES)[number];
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ManualPunchDto {
  @ApiProperty() @IsUUID() employeeId!: string;
  @ApiProperty({ description: 'ISO 8601 with a zone' })
  @IsISO8601({ strict: true })
  punchedAt!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class DateRangeDto {
  @ApiProperty() @IsDateString({ strict: true }) from!: string;
  @ApiProperty() @IsDateString({ strict: true }) to!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() employeeId?: string;
}

export class AttendanceSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  trackingFrom?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(720)
  windowBeforeMinutes?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(720)
  windowAfterMinutes?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3600)
  duplicateSeconds?: number;
}
