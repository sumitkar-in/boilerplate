import {
  LOAN_COUNTERPARTY_TYPES,
  LOAN_DAY_COUNTS,
  LOAN_METHODS,
  LOAN_PRODUCT_KINDS,
  type LoanCounterpartyType,
  type LoanProductKind,
} from '@boilerplate/contracts';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { IsMoneyMinor } from '../../../core/money';

export class CreateProductDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(32) code!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name!: string;
  @ApiProperty({ enum: LOAN_PRODUCT_KINDS })
  @IsIn(LOAN_PRODUCT_KINDS)
  kind!: LoanProductKind;
  @ApiPropertyOptional({ enum: LOAN_METHODS })
  @IsOptional()
  @IsIn(LOAN_METHODS)
  method?: string;
  @ApiPropertyOptional({ enum: LOAN_DAY_COUNTS })
  @IsOptional()
  @IsIn(LOAN_DAY_COUNTS)
  dayCount?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() principalLedgerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() interestLedgerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() accruedLedgerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() settlementLedgerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional({ description: 'Wait for approval before paying out' })
  @IsOptional()
  @IsBoolean()
  requiresApproval?: boolean;
  @ApiPropertyOptional({ description: 'Most one loan may be; null removes it' })
  @IsOptional()
  @IsMoneyMinor()
  maxPrincipalMinor?: string | null;
  @ApiPropertyOptional({ example: 'INR' })
  @IsOptional()
  @Matches(/^[A-Z]{3}$/)
  maxPrincipalCurrency?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  maxOpenPerEmployee?: number | null;
}
export class UpdateProductDto extends PartialType(CreateProductDto) {}

export class CreateAccountDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(64) accountNo!: string;
  @ApiProperty() @IsUUID() productId!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) partyRef!: string;
  @ApiPropertyOptional({ enum: LOAN_COUNTERPARTY_TYPES })
  @IsOptional()
  @IsIn(LOAN_COUNTERPARTY_TYPES)
  counterpartyType?: LoanCounterpartyType;
  @ApiPropertyOptional({ description: 'Required for an employee loan.' })
  @IsOptional()
  @IsUUID()
  employeeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiProperty({ description: 'Principal in minor units.' })
  @IsMoneyMinor()
  principalMinor!: string;
  @ApiProperty({ example: 'INR' }) @IsString() @MaxLength(3) currency!: string;
  @ApiProperty({ description: 'Yearly rate in basis points.' })
  @IsInt()
  @Min(0)
  @Max(100_000)
  rateBp!: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  penaltyBp?: number;
  @ApiProperty() @IsInt() @Min(1) @Max(1200) termMonths!: number;
  @ApiProperty({ example: '2026-04-01' })
  @IsDateString({ strict: true })
  startDate!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  collateralRef?: string;
}

export class IdempotentDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  idempotencyKey!: string;
  @ApiProperty({ example: '2026-04-01' })
  @IsDateString({ strict: true })
  date!: string;
}

export class RepayDto extends IdempotentDto {
  @ApiProperty({ description: 'Amount paid in minor units.' })
  @IsMoneyMinor()
  amountMinor!: string;
}

export class PrepayDto extends IdempotentDto {
  @ApiProperty({ description: 'Principal prepaid in minor units.' })
  @IsMoneyMinor()
  amountMinor!: string;
}

export class RateRevisionDto {
  @ApiProperty({ example: '2026-07-01' })
  @IsDateString({ strict: true })
  effectiveFrom!: string;
  @ApiProperty() @IsInt() @Min(0) @Max(100_000) rateBp!: number;
}

export class AccrueDto {
  @ApiProperty({ example: '2026-04-30' })
  @IsDateString({ strict: true })
  periodEnd!: string;
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  idempotencyKey!: string;
}

export class UpdateLoansSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['HALF_UP', 'HALF_EVEN', 'HALF_DOWN', 'UP', 'DOWN'])
  roundingMode?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  defaultPenaltyBp?: number;
}
