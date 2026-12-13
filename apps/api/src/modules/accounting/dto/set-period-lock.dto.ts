import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class SetPeriodLockDto {
  @ApiProperty({
    example: '2026-06-30',
    nullable: true,
    description:
      'Lock the books through this date (YYYY-MM-DD, not in the future), or null to remove the lock.',
  })
  @ValidateIf((o: SetPeriodLockDto) => o.lockedThrough !== null)
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  lockedThrough!: string | null;

  @ApiPropertyOptional({
    description:
      'Required when reopening a period (moving the date back or removing the lock).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
