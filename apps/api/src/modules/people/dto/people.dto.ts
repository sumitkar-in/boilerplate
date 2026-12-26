import {
  HR_EMPLOYMENT_STATUSES,
  HR_WORK_TIMES,
  type HrEmploymentStatus,
  type HrWorkTime,
  HR_EMPLOYEE_TYPES,
  HR_IDENTIFIER_KINDS,
  HR_PAYROLL_STATUSES,
  type HrEmployeeType,
  type HrIdentifierKind,
  type HrPayrollStatus,
} from '@boilerplate/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  IsArray,
  ArrayMaxSize,
  ArrayUnique,
  IsNotEmpty,
} from 'class-validator';
import { ListQueryDto } from '../../../core/common/query/list-query.dto';

const UUID = '[0-9a-fA-F-]{36}';
const BRANCH_FILTER = new RegExp(`^(none|${UUID})$`);
const COMPANY_FILTER = new RegExp(`^(main|${UUID})$`);

export class CreateProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() jobRoleId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() businessUnitId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() costCentreId?: string;
  @ApiPropertyOptional({ enum: HR_WORK_TIMES })
  @IsOptional()
  @IsIn(HR_WORK_TIMES)
  workTime?: HrWorkTime;
  @ApiProperty() @IsUUID() employeeId!: string;
  @ApiPropertyOptional({ enum: HR_EMPLOYEE_TYPES })
  @IsOptional()
  @IsIn(HR_EMPLOYEE_TYPES)
  type?: HrEmployeeType;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  designation?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() designationId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() gradeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiProperty({ example: '2026-04-01' })
  @IsDateString({ strict: true })
  joiningDate!: string;
  @ApiPropertyOptional({ description: 'Defaults from the probation setting' })
  @IsOptional()
  @IsDateString({ strict: true })
  probationEndDate?: string;
}

export class UpdateProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() jobRoleId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() businessUnitId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() costCentreId?: string;
  @ApiPropertyOptional({ enum: HR_WORK_TIMES })
  @IsOptional()
  @IsIn(HR_WORK_TIMES)
  workTime?: HrWorkTime;
  @ApiPropertyOptional({ enum: HR_EMPLOYEE_TYPES })
  @IsOptional()
  @IsIn(HR_EMPLOYEE_TYPES)
  type?: HrEmployeeType;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  designation?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() designationId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() gradeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional({
    description: 'Set to leave, null to reactivate.',
    nullable: true,
  })
  @IsOptional()
  @IsDateString({ strict: true })
  leavingDate?: string | null;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  leaveReason?: string;
  @ApiPropertyOptional({ description: 'Extend or shorten probation' })
  @IsOptional()
  @IsDateString({ strict: true })
  probationEndDate?: string;
}

export class RejoinDto {
  @ApiProperty({ example: '2026-04-01' })
  @IsDateString({ strict: true })
  joiningDate!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remarks?: string;
}

export class ProfileQueryDto extends ListQueryDto {
  @ApiPropertyOptional({ description: 'A branch id, or `none`' })
  @IsOptional()
  @Matches(BRANCH_FILTER)
  branch?: string;
  @ApiPropertyOptional({ description: 'A company id, or `main`' })
  @IsOptional()
  @Matches(COMPANY_FILTER)
  company?: string;
  @ApiPropertyOptional({ enum: HR_WORK_TIMES })
  @IsOptional()
  @IsIn(HR_WORK_TIMES)
  workTime?: HrWorkTime;
  @ApiPropertyOptional({ enum: HR_EMPLOYEE_TYPES })
  @IsOptional()
  @IsIn(HR_EMPLOYEE_TYPES)
  type?: HrEmployeeType;
  @ApiPropertyOptional({ enum: ['active', ...HR_EMPLOYMENT_STATUSES] })
  @IsOptional()
  @IsIn(['active', ...HR_EMPLOYMENT_STATUSES])
  status?: 'active' | HrEmploymentStatus;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  joinedFrom?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  joinedTo?: string;
  @ApiPropertyOptional({
    description: 'Unconfirmed employees whose probation ends by this date',
  })
  @IsOptional()
  @IsDateString({ strict: true })
  probationDueBy?: string;
}

export class SetIdentifierDto {
  @ApiProperty({ enum: HR_IDENTIFIER_KINDS })
  @IsIn(HR_IDENTIFIER_KINDS)
  kind!: HrIdentifierKind;
  @ApiProperty() @IsString() @MaxLength(64) value!: string;
}

export class PayrollStatusDto {
  @ApiProperty({ enum: HR_PAYROLL_STATUSES })
  @IsIn(HR_PAYROLL_STATUSES)
  status!: HrPayrollStatus;
  @ApiProperty({ example: '2026-04' })
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  effectiveMonth!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remarks?: string;
}

export class CreateRuleDto {
  @ApiProperty({ enum: ['format', 'threshold'] })
  @IsIn(['format', 'threshold'])
  kind!: 'format' | 'threshold';
  @ApiProperty() @IsString() @MaxLength(64) key!: string;
  @ApiProperty() @IsObject() value!: Record<string, unknown>;
  @ApiProperty() @IsDateString({ strict: true }) effectiveFrom!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() verified?: boolean;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  source?: string;
}

export class UpdateHrSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  noticeDays?: number;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsNotEmpty({ each: true })
  @MaxLength(64, { each: true })
  exitClearanceAreas?: string[];
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(16)
  codePrefix?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(12)
  codePadding?: number;
  @ApiPropertyOptional({ description: '0 turns probation off' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(36)
  probationMonths?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  documentMaxMb?: number;
}

export class ConfirmProfileDto {
  @ApiProperty({ example: '2026-10-01' })
  @IsDateString({ strict: true })
  confirmationDate!: string;
}

export class CsvExportDto {
  @ApiPropertyOptional({ enum: ['active', ...HR_EMPLOYMENT_STATUSES] })
  @IsOptional()
  @IsIn(['active', ...HR_EMPLOYMENT_STATUSES])
  status?: 'active' | HrEmploymentStatus;
  @ApiPropertyOptional({ enum: HR_WORK_TIMES })
  @IsOptional()
  @IsIn(HR_WORK_TIMES)
  workTime?: HrWorkTime;
  @ApiPropertyOptional({ enum: HR_EMPLOYEE_TYPES })
  @IsOptional()
  @IsIn(HR_EMPLOYEE_TYPES)
  type?: HrEmployeeType;
  @ApiPropertyOptional({ description: 'A branch id, or `none`' })
  @IsOptional()
  @Matches(BRANCH_FILTER)
  branch?: string;
  @ApiPropertyOptional({ description: 'A company id, or `main`' })
  @IsOptional()
  @Matches(COMPANY_FILTER)
  company?: string;
}

export class CsvImportDto {
  @ApiProperty({ description: 'The CSV text, with a header row.' })
  @IsString()
  @MaxLength(5_000_000)
  csv!: string;
}
