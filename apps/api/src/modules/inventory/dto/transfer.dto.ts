import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { MAX_STOCK_LINES } from './stock.dto';

const QUANTITY = /^\d{1,12}(\.\d{1,4})?$/;

export class TransferLineDto {
  @ApiProperty()
  @IsUUID()
  itemId!: string;

  @ApiProperty({ example: '2.500', description: 'In the base unit.' })
  @Matches(QUANTITY)
  quantity!: string;
}

export class CreateTransferDto {
  @ApiProperty()
  @IsUUID()
  fromWarehouseId!: string;

  @ApiProperty()
  @IsUUID()
  toWarehouseId!: string;

  @ApiProperty({ example: '2026-12-13' })
  @IsDateString()
  dispatchDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  narration?: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  idempotencyKey!: string;

  @ApiProperty({ type: [TransferLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_STOCK_LINES)
  @ValidateNested({ each: true })
  @Type(() => TransferLineDto)
  lines!: TransferLineDto[];
}

export class GrnLineDto {
  @ApiProperty()
  @IsUUID()
  itemId!: string;

  @ApiProperty({ example: '2.000', description: 'Arrived in good order.' })
  @Matches(QUANTITY)
  receivedQty!: string;

  @ApiPropertyOptional({
    example: '0.500',
    description: 'Missing or damaged; written off. Needs a reason.',
  })
  @IsOptional()
  @Matches(QUANTITY)
  shortQty?: string;
}

export class ReceiveTransferDto {
  @ApiProperty({ example: '2026-12-14' })
  @IsDateString()
  receiptDate!: string;

  @ApiPropertyOptional({
    description: 'Why goods are short; needed when any are.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  idempotencyKey!: string;

  @ApiProperty({ type: [GrnLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_STOCK_LINES)
  @ValidateNested({ each: true })
  @Type(() => GrnLineDto)
  lines!: GrnLineDto[];
}
