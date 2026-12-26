import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class WriteOffDto {
  @ApiProperty({ example: '2026-06-10' })
  @IsISO8601({ strict: true })
  @Matches(DATE)
  date!: string;

  @ApiProperty({ description: 'Minor units, up to what is still owed.' })
  @Matches(/^[1-9]\d{0,17}$/)
  amountMinor!: string;

  @ApiPropertyOptional({
    description:
      'Bad debt expense ledger; defaults to the accounting settings.',
  })
  @IsOptional()
  @IsUUID()
  expenseLedgerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  narration?: string;

  @ApiProperty({
    description: 'A repeat with the same key raises nothing new.',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(120)
  idempotencyKey!: string;
}
