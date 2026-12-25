import {
  HR_JOB_CHANGE_KINDS,
  type HrJobChangeKind,
} from '@boilerplate/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class JobChangeDto {
  @ApiProperty({ enum: HR_JOB_CHANGE_KINDS })
  @IsIn(HR_JOB_CHANGE_KINDS)
  kind!: HrJobChangeKind;
  @ApiProperty({ example: '2026-04-01' })
  @IsDateString({ strict: true })
  effectiveDate!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() managerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() designationId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() gradeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() jobRoleId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() businessUnitId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() costCentreId?: string;
}

export class SuspensionDto {
  @ApiProperty() @IsDateString({ strict: true }) fromDate!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  toDate?: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}

export class EndSuspensionDto {
  @ApiProperty() @IsDateString({ strict: true }) toDate!: string;
}
