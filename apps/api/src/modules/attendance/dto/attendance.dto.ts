import { ListQueryDto } from '../../../core/common/query/list-query.dto';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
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
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsLatitude,
  IsLongitude,
  ValidateBy,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { isAddressRule } from '../domain/capture';
import {
  ATTENDANCE_REQUEST_KINDS,
  PUNCH_SELF_SOURCES,
  type AttendanceRequestKind,
} from '@boilerplate/contracts';

// A code read at the door is a self punch too.
const SELF_SOURCES = [...PUNCH_SELF_SOURCES, 'qr'] as const;

export class SelfPunchDto {
  @ApiPropertyOptional({ enum: SELF_SOURCES })
  @IsOptional()
  @IsIn(SELF_SOURCES)
  source?: (typeof SELF_SOURCES)[number];
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
  @ApiPropertyOptional({ description: 'The rotating code, for source qr' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  code?: string;
  @ApiPropertyOptional() @IsOptional() @IsLatitude() latitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsLongitude() longitude?: number;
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

/** Both or neither: without a range, the latest punches. */
export class PunchRangeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;
}

/** A paged list over a date range, searched by employee name and narrowed by department. */
export class RangeListDto extends ListQueryDto {
  @ApiProperty() @IsDateString({ strict: true }) from!: string;
  @ApiProperty() @IsDateString({ strict: true }) to!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() employeeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string;
}

export class AttendanceSettingsDto {
  @ApiPropertyOptional({
    description: 'Accept reads from registered terminals',
  })
  @IsOptional()
  @IsBoolean()
  deviceCapture?: boolean;
  @ApiPropertyOptional({
    description: "Ignore a terminal's repeat read within this many seconds",
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3600)
  duplicatePunchSeconds?: number;

  @ApiPropertyOptional({ description: 'Addresses or CIDR ranges' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateBy(
    {
      name: 'addressRule',
      validator: {
        validate: (v: unknown) => typeof v === 'string' && isAddressRule(v),
        defaultMessage: () => 'each entry is an address or a CIDR range',
      },
    },
    { each: true },
  )
  allowedIps?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() locationCapture?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() geofenceRequired?: boolean;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  locationRetentionDays?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(3600)
  codeSeconds?: number;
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
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsEmail({}, { each: true })
  shortageAlertEmails?: string[];
  @ApiPropertyOptional({ description: 'Days ahead, today included' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  shortageAlertDays?: number;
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
  @ApiPropertyOptional({ description: 'Overtime asked to be paid' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  minutes?: number;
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
  @ApiPropertyOptional({ description: 'Leave unrequested overtime unpaid' })
  @IsOptional()
  @IsBoolean()
  acceptUnpaidOvertime?: boolean;
}

export class LockPersonDto {
  @ApiProperty({ description: 'Their last day' })
  @IsDateString({ strict: true })
  upTo!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  acceptMissingPunches?: boolean;
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  acceptUnpaidOvertime?: boolean;
}

export class ReopenPeriodDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}

// One batch from a device collector.
const MAX_BATCH = 500;

export class GeofenceDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @ApiProperty() @IsLatitude() latitude!: number;
  @ApiProperty() @IsLongitude() longitude!: number;
  @ApiProperty() @IsInt() @Min(10) @Max(100_000) radiusMetres!: number;
}

export class ImportPunchDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(64) employeeCode!: string;
  @ApiProperty() @IsISO8601({ strict: true }) punchedAt!: string;
  @ApiProperty({ description: "The device's own id for this punch" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(79)
  externalId!: string;
}

export class ImportPunchesDto {
  @ApiProperty({ description: 'Which device the batch was read from' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  deviceId!: string;

  @ApiProperty({ type: [ImportPunchDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_BATCH)
  @ValidateNested({ each: true })
  @Type(() => ImportPunchDto)
  punches!: ImportPunchDto[];
}

export class FieldCheckinDto {
  @ApiProperty() @IsLatitude() latitude!: number;
  @ApiProperty() @IsLongitude() longitude!: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}
