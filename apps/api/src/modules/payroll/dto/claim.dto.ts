import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ArrayNotEmpty,
  IsArray,
  IsNotEmpty,
} from 'class-validator';
import { IsMoneyMinor } from '../../../core/money';

export class CategoryDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @ApiProperty() @IsUUID() expenseLedgerId!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional({ description: 'Null removes the limit' })
  @IsOptional()
  @IsMoneyMinor()
  maxClaimMinor?: string | null;
  @ApiPropertyOptional({ description: 'Per calendar month; null removes it' })
  @IsOptional()
  @IsMoneyMinor()
  monthlyLimitMinor?: string | null;
  @ApiPropertyOptional({ example: 'INR' })
  @IsOptional()
  @Matches(/^[A-Z]{3}$/)
  limitCurrency?: string;
}

/** Arrives as form fields beside the receipt. */
export class ClaimDto {
  @ApiProperty({ enum: ['reimbursement', 'advance'] })
  @IsIn(['reimbursement', 'advance'])
  kind!: 'reimbursement' | 'advance';
  @ApiProperty() @IsMoneyMinor() amountMinor!: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  instalments?: number;
}

export class PayClaimDto {
  @ApiProperty({ description: 'The bank or payable ledger paid from' })
  @IsUUID()
  ledgerId!: string;
  @ApiPropertyOptional({ example: '2026-04-15' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  paidOn?: string;
}

export class BonusDto {
  @ApiProperty({ description: 'The year the bonus year starts in' })
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  year!: number;
  @ApiProperty({ description: 'The month it is paid with' })
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() expenseLedgerId?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID(undefined, { each: true })
  employeeIds?: string[];
}

export class CommissionDto {
  @ApiProperty({ description: 'Sales up to and including this day' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  upTo!: string;
  @ApiProperty({ description: 'The month it is paid with' })
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month!: string;
  @ApiProperty() @IsUUID() expenseLedgerId!: string;
}

export class CommissionQueryDto {
  @ApiProperty() @Matches(/^\d{4}-\d{2}-\d{2}$/) upTo!: string;
}

export class WeekDto {
  @ApiProperty({ description: 'First day of a week that has ended' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  weekStart!: string;
}

export class PayWeekDto extends WeekDto {
  @ApiProperty({ description: 'Bank or payable ledger the wages leave from' })
  @IsUUID()
  ledgerId!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  paidOn?: string;
  @ApiPropertyOptional({
    description: 'Pay only these rows; all prepared if absent',
  })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID(undefined, { each: true })
  rowIds?: string[];
}

export class ReverseWeeklyDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}

export class WeeklyFileDto extends WeekDto {
  @ApiProperty({ description: 'The bank ledger the wages left from' })
  @IsUUID()
  ledgerId!: string;
}

export class ClaimReportDto {
  @ApiProperty({ example: '2026-04' })
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  from!: string;
  @ApiProperty({ example: '2027-03' })
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  to!: string;
}
