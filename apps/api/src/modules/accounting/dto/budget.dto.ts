import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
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
  ValidateNested,
} from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LINES = 500;
const MAX_SHARES = 50;

export class BudgetLineDto {
  @ApiProperty()
  @IsUUID()
  ledgerId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  costCentreId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiProperty()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  periodStart!: string;

  @ApiProperty()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  periodEnd!: string;

  @ApiProperty()
  @Matches(/^\d{1,15}$/)
  amountMinor!: string;
}

export class BudgetDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  fiscalYearStart!: string;

  @ApiPropertyOptional({
    description: 'A line is over once spending passes this share of it.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  alertPercent?: number;

  @ApiProperty({ type: [BudgetLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => BudgetLineDto)
  lines!: BudgetLineDto[];
}

class ShareDto {
  @ApiProperty()
  @IsUUID()
  costCentreId!: string;

  @ApiProperty({ description: 'Basis points; the shares add to 10000.' })
  @IsInt()
  @Min(1)
  @Max(10_000)
  bp!: number;
}

export class CostTemplateDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ type: [ShareDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_SHARES)
  @ValidateNested({ each: true })
  @Type(() => ShareDto)
  shares!: ShareDto[];
}

export class SplitDto {
  @ApiProperty()
  @Matches(/^\d{1,15}$/)
  amountMinor!: string;
}
