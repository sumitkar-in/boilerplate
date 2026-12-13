import { ApiProperty } from '@nestjs/swagger';
import {
  IsInt,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { MINOR_UNITS } from './post-voucher.dto';

const KEY = /^[A-Za-z0-9._:-]+$/;

/** Allocates part or all of a settlement line to one bill. The date, party and currency are derived. */
export class AllocateDto {
  @ApiProperty({ description: 'The receipt or payment voucher.' })
  @IsUUID()
  settlementVoucherId!: string;

  @ApiProperty({
    description: 'The line of that voucher on the party ledger.',
    example: 2,
  })
  @IsInt()
  @Min(1)
  settlementLineNo!: number;

  @ApiProperty({
    example: '50000',
    description: 'Positive integer minor units.',
  })
  @IsString()
  @Matches(MINOR_UNITS)
  amountMinor!: string;

  @ApiProperty({
    description:
      'Client-generated; a retry with the same key never allocates twice.',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(KEY)
  idempotencyKey!: string;
}

/** Fills the party's oldest open bills (by due date) from the unapplied amount of one settlement line. */
export class AutoAllocateDto {
  @ApiProperty()
  @IsUUID()
  settlementVoucherId!: string;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  settlementLineNo!: number;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(KEY)
  idempotencyKey!: string;
}

export class ReverseAllocationDto {
  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(KEY)
  idempotencyKey!: string;
}
