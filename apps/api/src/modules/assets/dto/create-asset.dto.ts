import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { IsMoneyMinor } from '../../../core/money';

export class CreateAssetDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  assetNo!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiProperty()
  @IsUUID()
  categoryId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiProperty({ example: '2026-04-01' })
  @IsDateString({ strict: true })
  purchaseDate!: string;

  @ApiProperty({ description: 'Cost in minor units, as a string.' })
  @IsMoneyMinor()
  costMinor!: string;

  @ApiPropertyOptional({
    description:
      'Salvage in minor units; defaults to the category share of the cost.',
  })
  @IsOptional()
  @IsMoneyMinor()
  salvageMinor?: string;
}
