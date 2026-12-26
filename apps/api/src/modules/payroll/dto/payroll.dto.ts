import { COMPANY_PARAM } from '../domain/companies';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  PAYROLL_ADJUSTMENT_KINDS,
  PAYROLL_COMPONENT_CALCS,
  PAYROLL_COMPONENT_KINDS,
  PAYROLL_STATUTORY_CODES,
  PAYROLL_TDS_REGIMES,
  PAYROLL_WAGE_CATEGORIES,
  type PayrollWageCategory,
  PAYROLL_EXIT_REASONS,
  type PayrollExitReason,
} from '@boilerplate/contracts';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
  IsDefined,
} from 'class-validator';
import { IsMoneyMinor } from '../../../core/money';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const CODE = /^[A-Za-z_][A-Za-z0-9_]*$/;
/** Largest number of unpaid days a month can have. */
const MAX_DAYS = 31;
const MAX_ROWS = 2000;

export class CreateComponentDto {
  @ApiProperty() @IsString() @Matches(CODE) @MaxLength(32) code!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name!: string;
  @ApiProperty({ enum: PAYROLL_COMPONENT_KINDS })
  @IsIn(PAYROLL_COMPONENT_KINDS)
  kind!: string;
  @ApiProperty({ enum: PAYROLL_COMPONENT_CALCS })
  @IsIn(PAYROLL_COMPONENT_CALCS)
  calc!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  formula?: string;
  @ApiPropertyOptional({ enum: PAYROLL_STATUTORY_CODES })
  @IsOptional()
  @IsIn(PAYROLL_STATUTORY_CODES)
  statutory?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() taxable?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() countsInGross?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() prorate?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsUUID() expenseLedgerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() payableLedgerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdateComponentDto extends PartialType(CreateComponentDto) {}

export const DEFAULT_SCOPES = ['grade', 'department'] as const;

export class StructureDefaultDto {
  @ApiProperty({ enum: DEFAULT_SCOPES })
  @IsIn(DEFAULT_SCOPES)
  scope!: (typeof DEFAULT_SCOPES)[number];
  @ApiProperty() @IsUUID() scopeId!: string;
  @ApiProperty() @IsUUID() structureId!: string;
  @ApiProperty() @IsDateString({ strict: true }) effectiveFrom!: string;
}

export class SettlementDto {
  @ApiProperty() @IsUUID() employeeId!: string;
  @ApiPropertyOptional({ enum: PAYROLL_EXIT_REASONS })
  @IsOptional()
  @IsIn(PAYROLL_EXIT_REASONS)
  exitReason?: PayrollExitReason;
}

export class RecalculateDto {
  @ApiProperty() @IsDateString({ strict: true }) from!: string;
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(MAX_ROWS)
  @IsUUID(undefined, { each: true })
  employeeIds!: string[];
}

export class SuggestQueryDto {
  @ApiProperty() @IsDateString({ strict: true }) on!: string;
}

export class CreateStructureDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(32) code!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name!: string;
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(MAX_ROWS)
  @IsUUID(undefined, { each: true })
  componentIds!: string[];
}

export class AssignmentValueDto {
  @ApiProperty() @IsUUID() componentId!: string;
  @ApiProperty({ description: 'Full-month amount in minor units.' })
  @IsMoneyMinor()
  amountMinor!: string;
}

/** A new assignment is a revision: it never edits an earlier one. */
export class AssignDto {
  @ApiProperty() @IsUUID() structureId!: string;
  @ApiProperty({ example: '2026-04-01' })
  @IsDateString({ strict: true })
  effectiveFrom!: string;
  @ApiProperty({ example: 'INR' }) @IsString() @MaxLength(3) currency!: string;
  @ApiProperty({ type: [AssignmentValueDto] })
  @IsArray()
  @ArrayMaxSize(MAX_ROWS)
  @ValidateNested({ each: true })
  @Type(() => AssignmentValueDto)
  values!: AssignmentValueDto[];
  @ApiPropertyOptional({ enum: PAYROLL_TDS_REGIMES })
  @IsOptional()
  @IsIn(PAYROLL_TDS_REGIMES)
  tdsRegime?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(8)
  ptState?: string;
  @ApiPropertyOptional({ description: 'Not a member of the pension scheme' })
  @IsOptional()
  @IsBoolean()
  pensionExempt?: boolean;
  @ApiPropertyOptional({
    enum: ['monthly', 'daily', 'hourly'],
    description: 'For daily and hourly pay the amounts are rates.',
  })
  @IsOptional()
  @IsIn(['monthly', 'daily', 'hourly'])
  payBasis?: 'monthly' | 'daily' | 'hourly';
  @ApiPropertyOptional({
    enum: ['monthly', 'weekly'],
    description:
      'Weekly pays wages on account each week; daily and hourly pay only.',
  })
  @IsOptional()
  @IsIn(['monthly', 'weekly'])
  payFrequency?: 'monthly' | 'weekly';
  @ApiPropertyOptional({
    enum: PAYROLL_WAGE_CATEGORIES,
    description: 'Checked against the state minimum wage.',
  })
  @IsOptional()
  @IsIn(PAYROLL_WAGE_CATEGORIES)
  wageCategory?: PayrollWageCategory | null;
}

export class SettleEncashmentDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) note!: string;
}

export class HoldDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}

export class RuleDto {
  @ApiProperty({ example: 'pt.WB' }) @IsString() @MaxLength(32) key!: string;
  @ApiProperty() @IsDefined() value!: unknown;
  @ApiProperty() @IsDateString({ strict: true }) effectiveFrom!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() verified?: boolean;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  source?: string;
}

export class UnpaidDaysDto {
  @ApiProperty() @IsUUID() employeeId!: string;
  @ApiProperty()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(MAX_DAYS)
  days!: number;
}

export class PrepareRunDto {
  @ApiProperty({ example: '2026-04' }) @Matches(MONTH) month!: string;
  @ApiPropertyOptional({
    description:
      'A correction to a month that is already approved: only the differences, paid or recovered in a new run.',
  })
  @IsOptional()
  @IsBoolean()
  supplementary?: boolean;
  @ApiPropertyOptional({
    type: [String],
    description: 'Limit a correction to these employees.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ROWS)
  @IsUUID(undefined, { each: true })
  employeeIds?: string[];
  @ApiPropertyOptional({ type: [UnpaidDaysDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ROWS)
  @ValidateNested({ each: true })
  @Type(() => UnpaidDaysDto)
  unpaid?: UnpaidDaysDto[];
}

export class RunActionDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  idempotencyKey!: string;
  @ApiPropertyOptional({
    description:
      'Posting date; the last day of the month when left out. A correction to a closed period is usually posted in the current one.',
  })
  @IsOptional()
  @IsDateString({ strict: true })
  voucherDate?: string;
}

export class CreateAdjustmentDto {
  @ApiProperty() @IsUUID() employeeId!: string;
  @ApiProperty({ enum: PAYROLL_ADJUSTMENT_KINDS })
  @IsIn(PAYROLL_ADJUSTMENT_KINDS)
  kind!: string;
  @ApiProperty() @IsMoneyMinor() amountMinor!: string;
  @ApiProperty({ example: 'INR' }) @IsString() @MaxLength(3) currency!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
  @ApiProperty({ example: '2026-04' }) @Matches(MONTH) month!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() taxable?: boolean;
  @ApiProperty() @IsUUID() expenseLedgerId!: string;
  @ApiProperty() @IsUUID() payableLedgerId!: string;
}

export class UpdatePayrollSettingsDto {
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsEmail({}, { each: true })
  complianceAlertEmails?: string[];
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  complianceAlertDays?: number;
  @ApiPropertyOptional({
    description: "The employer's deduction account number",
  })
  @IsOptional()
  @Matches(/^[A-Z]{4}[0-9]{5}[A-Z]$/)
  employerTan?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Z]{5}[0-9]{4}[A-Z]$/)
  employerPan?: string;

  @ApiPropertyOptional({
    description: 'Calendar month from which only verified claims count',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  proofCutoffMonth?: number | null;
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['HALF_UP', 'HALF_EVEN', 'HALF_DOWN', 'UP', 'DOWN'])
  roundingMode?: string;
  @ApiPropertyOptional({ enum: PAYROLL_TDS_REGIMES })
  @IsOptional()
  @IsIn(PAYROLL_TDS_REGIMES)
  tdsRegime?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  fyStartMonth?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(8)
  ptState?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() separateApprover?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsUUID() netPayableLedgerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() loanRecoveryLedgerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() advanceLedgerId?: string;
  @ApiPropertyOptional({
    description: 'Share of the wage earned that weekly pay hands over.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  weeklyPayPercent?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  advanceMaxInstalments?: number;
}

export class EcrDto {
  @ApiProperty({ example: '2026-04' })
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(COMPANY_PARAM)
  company?: string;
}
