import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ATTENDANCE_REQUEST_KINDS,
  PUNCH_SELF_SOURCES,
  type AttendanceRequestKind,
} from '@boilerplate/contracts';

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

export class AttendanceRequestDto {
  @ApiProperty({ enum: ATTENDANCE_REQUEST_KINDS })
  @IsIn(ATTENDANCE_REQUEST_KINDS)
  kind!: AttendanceRequestKind;
  @ApiProperty() @IsDateString({ strict: true }) fromDate!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  toDate?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  inAt?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  outAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() shiftId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() withEmployeeId?: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}

export class LockPeriodDto {
  @ApiProperty({ example: '2026-04' })
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  acceptMissingPunches?: boolean;
}

export class ReopenPeriodDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}
