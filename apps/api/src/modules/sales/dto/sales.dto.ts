import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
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
import {
  SALES_DOCUMENT_KINDS,
  SALES_FREQUENCIES,
  type SalesDocumentKind,
  type SalesFrequency,
} from '@boilerplate/contracts';
import { ListQueryDto } from '../../../core/common/query/list-query.dto';
import { IsMoneyMinor } from '../../../core/money';
import { BillLineDto, BillPaymentDto, MAX_RETAIL_LINES } from '../../retail';

class LinesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  priceInclusive?: boolean;

  @ApiProperty({
    type: [BillLineDto],
    description: 'For a purchase order the unit price is the unit cost.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_RETAIL_LINES)
  @ValidateNested({ each: true })
  @Type(() => BillLineDto)
  lines!: BillLineDto[];
}

export class DocumentBodyDto extends LinesDto {
  @ApiProperty({ example: '2026-12-25' })
  @IsDateString()
  documentDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  validUntil?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  partyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMoneyMinor()
  billDiscountMinor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class CreateDocumentDto extends DocumentBodyDto {
  @ApiProperty({ enum: SALES_DOCUMENT_KINDS })
  @IsIn(SALES_DOCUMENT_KINDS)
  kind!: SalesDocumentKind;
}

export class DocumentsQueryDto extends ListQueryDto {
  @ApiProperty({ enum: SALES_DOCUMENT_KINDS })
  @IsIn(SALES_DOCUMENT_KINDS)
  kind!: SalesDocumentKind;
}

export class LotChoiceDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  lineNo!: number;

  @ApiProperty()
  @IsUUID()
  lotId!: string;
}

export class ConvertDto {
  @ApiProperty()
  @IsIn([...SALES_DOCUMENT_KINDS, 'bill', 'purchase'])
  to!: SalesDocumentKind | 'bill' | 'purchase';

  @ApiProperty({ example: '2026-12-25' })
  @IsDateString()
  date!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  seriesId?: string;

  @ApiPropertyOptional({ type: [BillPaymentDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => BillPaymentDto)
  payments?: BillPaymentDto[];

  @ApiPropertyOptional({ type: [LotChoiceDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_RETAIL_LINES)
  @ValidateNested({ each: true })
  @Type(() => LotChoiceDto)
  lots?: LotChoiceDto[];

  @ApiPropertyOptional({ description: 'Needed to make a purchase.' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  supplierBillNo?: string;
}

export class SalesSettingsDto {
  @IsOptional() @IsString() @MaxLength(2000) documentTerms?: string | null;
  @IsOptional() @Matches(/^[A-Za-z0-9/-]{0,8}$/) quotationPrefix?: string;
  @IsOptional() @Matches(/^[A-Za-z0-9/-]{0,8}$/) proformaPrefix?: string;
  @IsOptional() @Matches(/^[A-Za-z0-9/-]{0,8}$/) salesOrderPrefix?: string;
  @IsOptional() @Matches(/^[A-Za-z0-9/-]{0,8}$/) deliveryChallanPrefix?: string;
  @IsOptional() @Matches(/^[A-Za-z0-9/-]{0,8}$/) purchaseOrderPrefix?: string;
  @IsOptional() @IsInt() @Min(1) @Max(12) codePadding?: number;
}

export class RecurringDto extends LinesDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @ApiProperty()
  @IsUUID()
  partyId!: string;

  @ApiProperty({ enum: SALES_FREQUENCIES })
  @IsIn(SALES_FREQUENCIES)
  frequency!: SalesFrequency;

  @ApiProperty({ example: '2027-01-01' })
  @IsDateString()
  startDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class RecurringActiveDto {
  @ApiProperty()
  @IsBoolean()
  isActive!: boolean;
}

export class EmailDto {
  @ApiProperty()
  @IsEmail()
  to!: string;
}
