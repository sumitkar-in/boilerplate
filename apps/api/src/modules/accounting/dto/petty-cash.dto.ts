import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MINOR = /^\d{1,15}$/;

export class PettyCashDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ description: 'A cash ledger used by no other box.' })
  @IsUUID()
  ledgerId!: string;

  @ApiProperty({ description: 'The most the box should hold, in minor units.' })
  @Matches(MINOR)
  floatMinor!: string;

  @ApiPropertyOptional({ description: 'Defaults to the caller.' })
  @IsOptional()
  @IsUUID()
  custodianUserId?: string;
}

export class UpdatePettyCashDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(MINOR)
  floatMinor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'A member of this organisation.' })
  @IsOptional()
  @IsUUID()
  custodianUserId?: string;
}

class DatedDto {
  @ApiProperty()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  date!: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  idempotencyKey!: string;
}

export class ReplenishDto extends DatedDto {
  @ApiProperty({ description: 'Cash or bank ledger the money comes from.' })
  @IsUUID()
  fromLedgerId!: string;

  @ApiPropertyOptional({ description: 'Defaults to what tops up the float.' })
  @IsOptional()
  @Matches(MINOR)
  amountMinor?: string;
}

export class CashCountDto extends DatedDto {
  @ApiProperty()
  @Matches(MINOR)
  countedMinor!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
