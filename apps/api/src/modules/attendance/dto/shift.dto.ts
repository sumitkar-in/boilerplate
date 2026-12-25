import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { SHIFT_TARGETS, type ShiftTarget } from '@boilerplate/contracts';

const DAY = 24 * 60;

export class SegmentDto {
  @ApiProperty() @IsInt() @Min(0) @Max(DAY * 2) start!: number;
  @ApiProperty() @IsInt() @Min(1) @Max(DAY * 2) end!: number;
}

export class ShiftDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(120) name!: string;

  @ApiProperty({ type: [SegmentDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => SegmentDto)
  segments!: SegmentDto[];

  @ApiProperty() @IsInt() @Min(1) @Max(DAY) fullDayMinutes!: number;
  @ApiProperty() @IsInt() @Min(1) @Max(DAY) halfDayMinutes!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(DAY)
  breakMinutes?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(DAY)
  graceInMinutes?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(DAY)
  graceOutMinutes?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(DAY)
  overtimeAfterMinutes?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000)
  minStaff?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFlexible?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateShiftDto extends PartialType(ShiftDto) {}

export class AssignShiftDto {
  @ApiProperty() @IsUUID() shiftId!: string;
  @ApiProperty({ enum: SHIFT_TARGETS })
  @IsIn(SHIFT_TARGETS)
  targetType!: ShiftTarget;
  @ApiPropertyOptional()
  @ValidateIf((o: AssignShiftDto) => o.targetType !== 'default')
  @IsUUID()
  targetId?: string;
  @ApiProperty() @IsDateString({ strict: true }) fromDate!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  toDate?: string;
}

export class ShiftDateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  date?: string;
}
