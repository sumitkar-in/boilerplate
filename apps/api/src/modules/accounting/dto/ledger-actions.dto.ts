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
import { MINOR_UNITS } from './post-voucher.dto';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

class DatedLedgerActionDto {
  @ApiProperty({ example: '2026-04-01' })
  @IsISO8601({ strict: true })
  @Matches(DATE)
  date!: string;

  @ApiProperty({
    description:
      'Client-generated; a retry with the same key never posts twice.',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9._:-]+$/)
  idempotencyKey!: string;
}

export class LedgerOpeningDto extends DatedLedgerActionDto {
  @ApiProperty({ enum: ['debit', 'credit'] })
  @IsIn(['debit', 'credit'])
  side!: 'debit' | 'credit';

  @ApiProperty({ description: 'Whole minor units of the base currency.' })
  @Matches(MINOR_UNITS)
  amountMinor!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class LedgerMergeDto extends DatedLedgerActionDto {
  @ApiProperty({
    description: 'The ledger that takes the balance; same nature.',
  })
  @IsUUID()
  targetId!: string;
}
