import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { OPENING_BALANCES, OPENING_SIDES } from '../domain/opening';
import type { OpeningBalance, OpeningSide } from '../domain/opening';
import { MINOR_UNITS } from './post-voucher.dto';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A party's balance at the start of the books, in the base currency. */
export class PartyOpeningDto {
  @ApiProperty({
    example: '2026-04-01',
    description: 'On or before the first transaction.',
  })
  @IsISO8601({ strict: true })
  @Matches(DATE)
  date!: string;

  @ApiProperty({
    enum: OPENING_SIDES,
    description:
      'Which of the party ledgers: a customer receivable or a vendor payable.',
  })
  @IsIn([...OPENING_SIDES])
  side!: OpeningSide;

  @ApiProperty({
    enum: OPENING_BALANCES,
    description:
      'owed: the usual balance, becomes a bill. advance: the other way round, no bill.',
  })
  @IsIn([...OPENING_BALANCES])
  balance!: OpeningBalance;

  @ApiProperty({
    description: 'Whole minor units of the base currency, e.g. "1250000".',
  })
  @Matches(MINOR_UNITS)
  amountMinor!: string;

  @ApiPropertyOptional({
    description:
      "The vendor's invoice number. Required for an amount owed to a vendor.",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  billNo?: string;

  @ApiPropertyOptional({
    description: 'Due date of the bill. Defaults to the opening date.',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  dueDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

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
