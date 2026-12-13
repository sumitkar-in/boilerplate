import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class LockPeriodRangeDto {
  @ApiProperty({
    example: '2026-04-01',
    description: 'First locked date (YYYY-MM-DD).',
  })
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from!: string;

  @ApiProperty({
    example: '2026-06-30',
    description:
      'Last locked date (YYYY-MM-DD), on or after from, not in the future.',
  })
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to!: string;

  @ApiPropertyOptional({ description: 'Why the period is locked.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class UnlockPeriodRangeDto {
  @ApiProperty({
    description: 'Why the period is reopened (at least 3 characters).',
  })
  @IsString()
  @MaxLength(500)
  reason!: string;
}
