import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { MAX_CREDIT_DAYS } from '../domain/credit';

/** Fields left out are unchanged; null clears one. The limit is minor units in the base currency, as a string. */
export class PartyCreditDto {
  @ApiPropertyOptional({
    nullable: true,
    description: 'Whole minor units of the base currency, e.g. "1250000".',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{1,18}$/, {
    message: 'creditLimitMinor must be whole minor units',
  })
  creditLimitMinor?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CREDIT_DAYS)
  creditDays?: number | null;
}
