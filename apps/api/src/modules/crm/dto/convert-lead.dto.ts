import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { IsCurrencyCode, IsMoneyMinor } from '../../../core/money';

export class ConvertLeadDealDto {
  @ApiProperty({ example: 'First order' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  pipelineId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  stageId!: string;

  @ApiProperty({ example: '125000', description: 'Minor units as a string' })
  @IsMoneyMinor()
  amountMinor!: string;

  @ApiProperty({ example: 'INR' })
  @IsCurrencyCode()
  currency!: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  expectedClose?: string;
}

export class ConvertLeadDto {
  @ApiPropertyOptional({
    description: 'Defaults to the lead company, then the lead name',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  accountName?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  createContact?: boolean;

  @ApiPropertyOptional({ type: ConvertLeadDealDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ConvertLeadDealDto)
  deal?: ConvertLeadDealDto;
}
