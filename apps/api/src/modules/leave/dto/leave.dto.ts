import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  NotEquals,
} from 'class-validator';
import {
  LEAVE_REQUEST_STATUSES,
  LEAVE_UNITS_PER_DAY,
  type LeaveRequestStatus,
} from '@boilerplate/contracts';
import { ListQueryDto } from '../../../core/common/query/list-query.dto';

// One allocation may not exceed a year of days either way.
const MAX_UNITS = 366 * LEAVE_UNITS_PER_DAY;

export class LeaveSettingsDto {
  @ApiPropertyOptional({ description: 'Optional holidays each a year' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  optionalHolidayQuota?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(1440)
  dayMinutes?: number;

  @ApiPropertyOptional({ description: 'Weekdays off, 0 = Sunday' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  // At least one working day must remain.
  @ArrayMaxSize(6)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  weeklyOff?: number[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  yearStartMonth?: number;
}

export class CompOffDto {
  @ApiProperty() @IsDateString({ strict: true }) workedOn!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() halfDay?: boolean;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CalendarQueryDto {
  @ApiProperty() @IsDateString({ strict: true }) from!: string;
  @ApiProperty() @IsDateString({ strict: true }) to!: string;
}

export class BalanceReportDto extends ListQueryDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2200)
  year!: number;
}

export class HolidayDto {
  @ApiProperty() @IsDateString({ strict: true }) holidayDate!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(128) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isOptional?: boolean;
}

export class LeaveTypeDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(128) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isPaid?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowNegative?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() countNonWorking?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowHours?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isCompOff?: boolean;
}
export class UpdateLeaveTypeDto extends PartialType(LeaveTypeDto) {}

export class AllocateDto {
  @ApiProperty() @IsUUID() employeeId!: string;
  @ApiProperty() @IsUUID() leaveTypeId!: string;
  @ApiProperty() @IsInt() @Min(2000) @Max(2200) leaveYear!: number;
  @ApiProperty({
    description: 'Thousandths of a day; negative takes leave away',
  })
  @IsInt()
  @NotEquals(0)
  @Min(-MAX_UNITS)
  @Max(MAX_UNITS)
  units!: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ApplyLeaveDto {
  @ApiProperty() @IsUUID() leaveTypeId!: string;
  @ApiProperty() @IsDateString({ strict: true }) fromDate!: string;
  @ApiProperty() @IsDateString({ strict: true }) toDate!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() halfDay?: boolean;
  @ApiPropertyOptional({ description: 'Short leave on one date' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.25)
  @Max(24)
  hours?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class BalanceQueryDto {
  @ApiPropertyOptional({
    description: 'Leave year; the current one if omitted',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2200)
  year?: number;
}

export class DecisionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class LeaveRequestQueryDto extends ListQueryDto {
  @ApiPropertyOptional({ enum: LEAVE_REQUEST_STATUSES })
  @IsOptional()
  @IsIn(LEAVE_REQUEST_STATUSES)
  status?: LeaveRequestStatus;
}

export class ConflictQueryDto {
  @ApiProperty({ description: 'Leave request ids, comma separated' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.split(',') : value,
  )
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID(undefined, { each: true })
  ids!: string[];
}

export class BalanceExportDto {
  @ApiProperty() @IsInt() @Min(2000) @Max(2100) year!: number;
}
