import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { IsMoneyMinor } from '../../../core/money';
import { BillPreviewDto } from './retail.dto';

export class EmailBillDto {
  @ApiProperty()
  @IsEmail()
  to!: string;
}

export class SeriesDto {
  @ApiProperty()
  @Matches(/^[A-Za-z0-9._-]{1,32}$/)
  code!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  // GST limits an invoice number to 16 characters; the digits take the rest.
  @ApiProperty()
  @Matches(/^[A-Za-z0-9/-]{1,8}$/)
  prefix!: string;
}

export class CouponDto {
  @ApiProperty()
  @Matches(/^[A-Za-z0-9_-]{2,32}$/)
  code!: string;

  @ApiProperty({ enum: ['percent', 'amount'] })
  @IsIn(['percent', 'amount'])
  kind!: 'percent' | 'amount';

  @ApiPropertyOptional({ description: 'Basis points: 1000 = 10%.' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  valueBp?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMoneyMinor()
  valueMinor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMoneyMinor()
  minBillMinor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  validFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  validTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  maxUses?: number;
}

export class ActiveDto {
  @ApiProperty()
  @IsBoolean()
  isActive!: boolean;
}

class DraftBillDto extends BillPreviewDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  shipToId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  seriesId?: string;
}

export class DraftDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  label!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  replacesBillId?: string;

  @ApiProperty({ type: DraftBillDto })
  @ValidateNested()
  @Type(() => DraftBillDto)
  bill!: DraftBillDto;
}

export class AdvanceDto {
  @ApiProperty({ example: '2026-12-25' })
  @IsDateString()
  advanceDate!: string;

  @ApiProperty()
  @IsUUID()
  partyId!: string;

  @ApiProperty()
  @IsUUID()
  modeId!: string;

  @ApiProperty()
  @IsMoneyMinor()
  amountMinor!: string;

  @ApiPropertyOptional({ description: 'UTR, card slip or transaction id.' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  reference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  idempotencyKey!: string;
}

export class ApplyAdvanceDto {
  @ApiProperty()
  @IsUUID()
  billId!: string;

  @ApiProperty()
  @IsMoneyMinor()
  amountMinor!: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  idempotencyKey!: string;
}
