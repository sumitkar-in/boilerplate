import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsDateString,
  IsOptional,
  IsUUID,
} from 'class-validator';
import { IsMoneyMinor } from '../../../core/money';
import { MAX_RETAIL_LINES } from './retail.dto';

export class CreatePriceDto {
  @ApiProperty()
  @IsUUID()
  itemId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  partyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  groupId?: string;

  @ApiProperty()
  @IsMoneyMinor()
  priceMinor!: string;

  @ApiProperty({ example: '2026-12-01' })
  @IsDateString()
  validFrom!: string;
}

export class CustomerPricesQueryDto {
  @ApiProperty({ description: 'Item ids, comma separated.' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.split(',') : (value as unknown),
  )
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_RETAIL_LINES)
  @IsUUID(undefined, { each: true })
  itemIds!: string[];

  @ApiProperty({ example: '2026-12-01' })
  @IsDateString()
  date!: string;
}
