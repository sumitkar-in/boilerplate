import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBase64,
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
import { IsMoneyMinor } from '../../../core/money';
import { ACCOUNTING_CSV_LIMITS } from '../jobs/accounting-csv.types';

export class ImportStatementDto {
  @ApiProperty()
  @IsUUID()
  bankAccountId!: string;

  @ApiProperty({ description: 'Minor units; negative when overdrawn.' })
  @IsMoneyMinor()
  openingBalanceMinor!: string;

  @ApiProperty({ description: 'Minor units; negative when overdrawn.' })
  @IsMoneyMinor()
  closingBalanceMinor!: string;

  @ApiProperty({
    description:
      'Header: date (YYYY-MM-DD), description, reference, withdrawal, deposit.',
  })
  @ValidateIf((o: ImportStatementDto) => !o.xlsx)
  @IsString()
  @IsNotEmpty()
  @MaxLength(ACCOUNTING_CSV_LIMITS.maxCsvChars)
  csv!: string;

  @ApiPropertyOptional({
    description: 'The same columns as an .xlsx file, base64.',
  })
  @IsOptional()
  @IsBase64()
  @MaxLength(ACCOUNTING_CSV_LIMITS.maxCsvChars)
  xlsx?: string;
}

class PageDto {
  @ApiProperty()
  @IsUUID()
  bankAccountId!: string;

  @ApiPropertyOptional({ default: 50, maximum: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number = 50;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

export class StatementLinesQueryDto extends PageDto {
  @ApiPropertyOptional({ enum: ['unmatched', 'matched', 'all'] })
  @IsOptional()
  @IsIn(['unmatched', 'matched', 'all'])
  status?: 'unmatched' | 'matched' | 'all';
}

export class StatementsQueryDto extends PageDto {}

export class CandidatesQueryDto extends PageDto {
  @ApiProperty()
  @IsUUID()
  statementLineId!: string;
}

export class ReconciliationReportQueryDto {
  @ApiProperty()
  @IsUUID()
  bankAccountId!: string;

  @ApiPropertyOptional({ example: '2026-06-30' })
  @IsOptional()
  @IsDateString({ strict: true })
  asOf?: string;
}

export class MatchEntryDto {
  @ApiProperty()
  @IsUUID()
  voucherId!: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(32767)
  lineNo!: number;
}

export class MatchDto {
  @ApiProperty({ type: [MatchEntryDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => MatchEntryDto)
  entries!: MatchEntryDto[];

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  idempotencyKey!: string;
}

export class UnmatchDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  idempotencyKey!: string;
}

export class SuggestionsQueryDto {
  @ApiProperty()
  @IsUUID()
  bankAccountId!: string;
}

export class LineVoucherDto {
  @ApiProperty({
    description: 'The other side: a charge, interest or party ledger.',
  })
  @IsUUID()
  ledgerId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  narration?: string;

  @ApiProperty()
  @IsString()
  @MaxLength(80)
  idempotencyKey!: string;
}
