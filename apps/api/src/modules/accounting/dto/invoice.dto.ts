import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CURRENCY_EXPONENTS } from '@boilerplate/contracts';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { MAX_ITEMS } from '../domain/invoice';
import { MINOR_UNITS } from './post-voucher.dto';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class ItemDto {
  @ApiProperty({
    description:
      'Sales: an income ledger. Purchase: an expense or asset ledger. Expense: an expense ledger. Sales and purchase documents fall back to the default ledger.',
  })
  @IsOptional()
  @IsUUID()
  ledgerId?: string;

  @ApiProperty({
    example: '250000',
    description: 'Positive integer minor units (paise, cents).',
  })
  @IsString()
  @Matches(MINOR_UNITS)
  amountMinor!: string;

  @ApiPropertyOptional({ example: 'Consulting, June' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  narration?: string;

  @ApiPropertyOptional({
    description:
      'Tax code for this item. Needs the company jurisdiction in the tax settings and the counterparty jurisdiction.',
  })
  @IsOptional()
  @IsUUID()
  taxCodeId?: string;

  @ApiPropertyOptional({
    description: 'The cost centre the whole item belongs to.',
  })
  @IsOptional()
  @IsUUID()
  costCentreId?: string;

  @ApiPropertyOptional({ description: 'HSN or SAC code, for tax returns.' })
  @IsOptional()
  @Matches(/^[0-9]{2,8}$/)
  hsnCode?: string;

  @ApiPropertyOptional({ example: 'NOS' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  unitCode?: string;

  @ApiPropertyOptional({ example: '2.5' })
  @IsOptional()
  @Matches(/^\d{1,14}(\.\d{1,4})?$/)
  quantity?: string;
}

abstract class DocumentBaseDto {
  @ApiProperty({ example: '2026-06-01', description: 'YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  @Matches(DATE)
  date!: string;

  @ApiProperty({
    example: 'INR',
    description: 'Must equal the base currency of the books.',
  })
  @IsIn(Object.keys(CURRENCY_EXPONENTS))
  currency!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  narration?: string;

  @ApiPropertyOptional({
    description: 'Optional branch (core/org). Must exist and be active.',
  })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({
    description:
      'True when item amounts already include tax. Defaults to the tax settings.',
  })
  @IsOptional()
  @IsBoolean()
  priceInclusive?: boolean;

  @ApiPropertyOptional({
    description:
      "The counterparty's jurisdiction, for an expense paid now where there is no party profile to read it from.",
  })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_/-]{0,31}$/)
  counterpartyJurisdiction?: string;

  @ApiProperty({ type: [ItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => ItemDto)
  items!: ItemDto[];

  @ApiProperty({
    description:
      'Client-generated; a retry with the same key never posts twice.',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(/^[A-Za-z0-9._:-]+$/)
  idempotencyKey!: string;
}

export class SalesInvoiceDto extends DocumentBaseDto {
  @ApiPropertyOptional({
    description:
      'Makes this a debit note that adds to an earlier sales invoice of the same customer, filed as such in GSTR-1.',
  })
  @IsOptional()
  @IsUUID()
  addsToInvoiceId?: string;

  @ApiPropertyOptional({
    description:
      'Rounds the total to a whole unit of the currency; the difference goes to the round-off ledger.',
  })
  @IsOptional()
  @IsBoolean()
  roundOff?: boolean;

  @ApiPropertyOptional({
    description:
      'Section code to deduct (TDS) or collect (TCS) income-tax under.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  withholdingSection?: string;

  @ApiProperty({ description: 'A customer (or both) party.' })
  @IsUUID()
  partyId!: string;

  @ApiPropertyOptional({
    description: 'Defaults to the invoice date (due on receipt).',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  dueDate?: string;
}

const POSITIVE_QUANTITY = /^\d{1,12}(\.\d{1,4})?$/;

export class StockReturnLotDto {
  @ApiProperty({ description: 'Batch number, serial number or IMEI.' })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  lotNo!: string;

  @ApiPropertyOptional({ example: '2027-06-30' })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  expiryDate?: string;

  @ApiPropertyOptional({ example: '2026-06-30' })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  mfgDate?: string;
}

export class StockReturnLineDto {
  @ApiProperty({ description: 'Inventory item being returned to stock.' })
  @IsUUID()
  itemId!: string;

  @ApiProperty({ description: 'Warehouse receiving the returned stock.' })
  @IsUUID()
  warehouseId!: string;

  @ApiProperty({
    example: '2.000',
    description: 'Positive decimal quantity in the base unit.',
  })
  @IsString()
  @Matches(POSITIVE_QUANTITY)
  quantity!: string;

  @ApiPropertyOptional({
    description:
      'Optional unit cost in minor units. Defaults to the current average cost when stock is on hand.',
  })
  @IsOptional()
  @IsString()
  @Matches(MINOR_UNITS)
  unitCostMinor?: string;

  @ApiPropertyOptional({
    description: 'Existing lot ID when returning into a known tracked lot.',
  })
  @IsOptional()
  @IsUUID()
  lotId?: string;

  @ApiPropertyOptional({
    type: StockReturnLotDto,
    description: 'New or existing lot details for a tracked item.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => StockReturnLotDto)
  lot?: StockReturnLotDto;
}

export class SalesReturnDto extends DocumentBaseDto {
  @ApiProperty({ description: 'A customer (or both) party.' })
  @IsUUID()
  partyId!: string;

  @ApiPropertyOptional({
    type: [StockReturnLineDto],
    description:
      'Optional inventory items returned to stock. Posted atomically with the credit note.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => StockReturnLineDto)
  stockItems?: StockReturnLineDto[];
}

export class PurchaseReturnDto extends DocumentBaseDto {
  @ApiPropertyOptional({
    description:
      'The buyer pays the tax itself: the supplier is owed the items only.',
  })
  @IsOptional()
  @IsBoolean()
  reverseCharge?: boolean;

  @ApiProperty({ description: 'A vendor (or both) party.' })
  @IsUUID()
  partyId!: string;

  @ApiPropertyOptional({
    type: [StockReturnLineDto],
    description:
      'Optional inventory items returned to the vendor (issued out of stock). Posted atomically with the debit note.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => StockReturnLineDto)
  stockItems?: StockReturnLineDto[];
}

export class PurchaseInvoiceDto extends DocumentBaseDto {
  @ApiPropertyOptional({
    description:
      'Rounds the total to a whole unit of the currency; the difference goes to the round-off ledger.',
  })
  @IsOptional()
  @IsBoolean()
  roundOff?: boolean;

  @ApiPropertyOptional({
    description:
      'Section code to deduct (TDS) or collect (TCS) income-tax under.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  withholdingSection?: string;

  @ApiPropertyOptional({
    description:
      'The buyer pays the tax itself: the supplier is owed the items only.',
  })
  @IsOptional()
  @IsBoolean()
  reverseCharge?: boolean;

  @ApiProperty({ description: 'A vendor (or both) party.' })
  @IsUUID()
  partyId!: string;

  @ApiProperty({
    example: 'INV/26/0457',
    description: "The vendor's own invoice number.",
  })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  billNo!: string;

  @ApiPropertyOptional({
    description:
      "The date on the vendor's invoice, when it is booked later. Tax rates, credit days and GST matching use it.",
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  billDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  dueDate?: string;
}

/**
 * An expense. Paid now: give `paidFromLedgerId` (cash or bank). On credit: give `partyId` and `billNo`
 * (the vendor's invoice number); it becomes a payable bill. Exactly one of the two.
 */
export class ExpenseDto extends DocumentBaseDto {
  @ApiPropertyOptional({
    description:
      'Section code to deduct (TDS) or collect (TCS) income-tax under.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  withholdingSection?: string;

  @ApiPropertyOptional({
    description:
      'The buyer pays the tax itself: the supplier is owed the items only.',
  })
  @IsOptional()
  @IsBoolean()
  reverseCharge?: boolean;

  @ApiPropertyOptional({
    description: 'Cash or bank ledger the expense was paid from.',
  })
  @IsOptional()
  @IsUUID()
  paidFromLedgerId?: string;

  @ApiPropertyOptional({
    description: 'A vendor, for an expense booked on credit.',
  })
  @IsOptional()
  @IsUUID()
  partyId?: string;

  @ApiPropertyOptional({
    description: "The vendor's invoice number; required with partyId.",
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  billNo?: string;

  @ApiPropertyOptional({
    description:
      "The date on the vendor's invoice, when it is booked later. Tax rates, credit days and GST matching use it.",
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  billDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  dueDate?: string;
}

/** Income without a sales invoice: received into cash or bank, or on credit to a customer. */
export class IncomeDto extends DocumentBaseDto {
  @ApiPropertyOptional({ description: 'Cash or bank ledger received into.' })
  @IsOptional()
  @IsUUID()
  receivedIntoLedgerId?: string;

  @ApiPropertyOptional({ description: 'A customer, for income on credit.' })
  @IsOptional()
  @IsUUID()
  partyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  dueDate?: string;
}
