import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MINOR = /^\d{1,15}$/;
const MAX_ENTRIES = 500;

export class PanDto {
  @ApiProperty()
  @IsString()
  @MaxLength(10)
  pan!: string;
}

export class CertificateDto {
  @ApiProperty()
  @IsUUID()
  partyId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  sectionCode!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  reference!: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(10_000)
  rateBp!: number;

  @ApiProperty()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  validFrom!: string;

  @ApiProperty()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  validTo!: string;

  @ApiProperty()
  @Matches(/^[1-9]\d{0,14}$/)
  limitMinor!: string;
}

export class ChallanDto {
  @ApiProperty()
  @IsIn(['tds', 'tcs'])
  kind!: 'tds' | 'tcs';

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  challanNo!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(16)
  bankCode?: string;

  @ApiProperty()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  paidOn!: string;

  @ApiProperty()
  @IsUUID()
  paidFromLedgerId!: string;

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_ENTRIES)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  voucherIds!: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(MINOR)
  interestMinor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(MINOR)
  lateFeeMinor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  chargesLedgerId?: string;
}

export class QuarterDto {
  @ApiProperty()
  @IsIn(['tds', 'tcs'])
  kind!: 'tds' | 'tcs';

  @ApiProperty({ description: 'Calendar year the financial year starts in.' })
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2200)
  year!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4)
  quarter!: number;
}

export class IssuedDto extends QuarterDto {
  @ApiProperty()
  @IsUUID()
  partyId!: string;

  @ApiProperty()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  issuedOn!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  reference?: string;
}
