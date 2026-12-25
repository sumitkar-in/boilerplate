import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { IsMoneyMinor } from '../../../core/money';
import { BillPaymentDto, BillPreviewDto, MAX_RETAIL_LINES } from './retail.dto';

export class ReturnLineDto {
  @ApiProperty({ description: 'The line of the bill or purchase.' })
  @IsInt()
  @Min(1)
  lineNo!: number;

  @ApiProperty({ example: '1' })
  @Matches(/^\d{1,12}(\.\d{1,4})?$/)
  quantity!: string;

  @ApiPropertyOptional({
    description:
      'Purchase return of an item tracked by lot: the lot sent back.',
  })
  @IsOptional()
  @IsUUID()
  lotId?: string;
}

export class ReturnPreviewDto {
  @ApiProperty({ type: [ReturnLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_RETAIL_LINES)
  @ValidateNested({ each: true })
  @Type(() => ReturnLineDto)
  lines!: ReturnLineDto[];
}

class CreateReturnDto extends ReturnPreviewDto {
  @ApiProperty({ example: '2026-12-14' })
  @IsDateString()
  returnDate!: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;

  @ApiProperty({ description: 'Sent again on a retry so nothing posts twice.' })
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  idempotencyKey!: string;
}

export class CreateSalesReturnDto extends CreateReturnDto {
  @ApiPropertyOptional({
    type: [BillPaymentDto],
    description: 'Money handed back; the rest comes off the customer account.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => BillPaymentDto)
  refunds?: BillPaymentDto[];
}

export class CreatePurchaseReturnDto extends CreateReturnDto {
  @ApiProperty({ description: 'The warehouse the goods leave from.' })
  @IsUUID()
  warehouseId!: string;
}

export class PurchasePreviewLineDto {
  @ApiProperty()
  @IsUUID()
  itemId!: string;

  @ApiProperty({ example: '10' })
  @Matches(/^\d{1,12}(\.\d{1,4})?$/)
  quantity!: string;

  @ApiProperty()
  @IsMoneyMinor()
  unitCostMinor!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMoneyMinor()
  discountMinor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  taxCodeId?: string | null;
}

export class PurchasePreviewDto {
  @ApiProperty()
  @IsUUID()
  partyId!: string;

  @ApiProperty({ example: '2026-12-13' })
  @IsDateString()
  purchaseDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiProperty({ type: [PurchasePreviewLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_RETAIL_LINES)
  @ValidateNested({ each: true })
  @Type(() => PurchasePreviewLineDto)
  lines!: PurchasePreviewLineDto[];
}

export class ExchangeBillDto extends BillPreviewDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  warehouseId?: string;
}

/** Goods come back and others go out, as one document pair. */
export class ExchangeDto extends CreateSalesReturnDto {
  /** Shorter than elsewhere: the return and the bill add a suffix to it. */
  @MaxLength(80)
  declare idempotencyKey: string;

  @ApiProperty({ type: ExchangeBillDto })
  @ValidateNested()
  @Type(() => ExchangeBillDto)
  bill!: ExchangeBillDto;

  @ApiPropertyOptional({
    type: [BillPaymentDto],
    description: 'Money taken for what the returned goods do not cover.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => BillPaymentDto)
  payments?: BillPaymentDto[];
}
