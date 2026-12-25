import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { COMPANY_PARAM } from '../domain/companies';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsInt,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

const AMOUNT = /^[1-9]\d{0,14}$/;
const MAX_ALLOCATIONS = 12;

export class AllocationDto {
  @ApiProperty({ example: '2026-04' })
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month!: string;

  @ApiProperty() @Matches(AMOUNT) amountMinor!: string;
}

export class ChallanDto {
  @ApiPropertyOptional({ description: 'The further company; none: main' })
  @IsOptional()
  @IsUUID()
  entityId?: string;
  @ApiProperty() @Matches(/^\d{7}$/) bsrCode!: string;
  @ApiProperty() @Matches(/^\d{1,5}$/) serial!: string;
  @ApiProperty() @IsDateString({ strict: true }) depositedOn!: string;
  @ApiProperty() @Matches(AMOUNT) amountMinor!: string;
  @ApiProperty() @Matches(/^[A-Z]{3}$/) currency!: string;

  @ApiProperty({ type: [AllocationDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(MAX_ALLOCATIONS)
  @ValidateNested({ each: true })
  @Type(() => AllocationDto)
  allocations!: AllocationDto[];
}

export class TdsReturnDto {
  @ApiProperty({ description: 'The year the tax year starts in' })
  @IsInt()
  @Min(2000)
  @Max(2200)
  year!: number;

  @ApiProperty() @IsInt() @Min(1) @Max(4) quarter!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(COMPANY_PARAM)
  company?: string;
}
