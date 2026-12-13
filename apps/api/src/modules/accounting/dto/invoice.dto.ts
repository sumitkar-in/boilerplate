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
      'Sales: an income ledger. Purchase: an expense or asset ledger. Expense: an expense ledger.',
  })
  @IsUUID()
  ledgerId!: string;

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

export class PurchaseInvoiceDto extends DocumentBaseDto {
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

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  dueDate?: string;
}
