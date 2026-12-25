import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  LEAVE_ACCRUAL_KINDS,
  LEAVE_UNITS_PER_DAY,
  type LeaveAccrualKind,
} from '@boilerplate/contracts';

// Nothing about one type can exceed a year of days.
const MAX_UNITS = 366 * LEAVE_UNITS_PER_DAY;

export class LeavePolicyDto {
  @ApiProperty() @IsDateString({ strict: true }) effectiveFrom!: string;

  @ApiProperty({ enum: LEAVE_ACCRUAL_KINDS })
  @IsIn(LEAVE_ACCRUAL_KINDS)
  accrual!: LeaveAccrualKind;

  @ApiProperty({ description: 'Thousandths of a day' })
  @IsInt()
  @Min(0)
  @Max(MAX_UNITS)
  annualUnits!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(LEAVE_UNITS_PER_DAY)
  roundingUnits?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_UNITS)
  carryForwardMaxUnits?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(11)
  carryForwardExpiryMonths?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_UNITS)
  encashMaxUnits?: number;
}

export class EncashDto {
  @ApiProperty() @IsUUID() employeeId!: string;
  @ApiProperty() @IsUUID() leaveTypeId!: string;
  @ApiProperty() @IsInt() @Min(2000) @Max(2200) leaveYear!: number;
  @ApiProperty({ description: 'Thousandths of a day' })
  @IsInt()
  @Min(1)
  @Max(MAX_UNITS)
  units!: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
