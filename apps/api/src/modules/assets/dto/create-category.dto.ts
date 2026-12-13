import {
  DEPRECIATION_METHODS,
  type DepreciationMethod,
} from '@boilerplate/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateCategoryDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  code!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiProperty({ enum: DEPRECIATION_METHODS })
  @IsIn(DEPRECIATION_METHODS)
  method!: DepreciationMethod;

  @ApiPropertyOptional({ description: 'Straight line: life in months.' })
  @IsOptional()
  @IsInt()
  @Min(1)
  usefulLifeMonths?: number;

  @ApiPropertyOptional({
    description: 'Share of the cost kept at the end, in basis points.',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000)
  salvageBp?: number;

  @ApiPropertyOptional({
    description: 'Written down value: yearly rate in basis points.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000)
  rateBp?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assetLedgerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  accumulatedLedgerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  expenseLedgerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
