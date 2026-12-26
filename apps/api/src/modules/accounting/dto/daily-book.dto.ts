import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
} from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class DailyBookQueryDto {
  @ApiProperty()
  @IsUUID()
  ledgerId!: string;

  @ApiProperty()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  from!: string;

  @ApiProperty()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  to!: string;

  @ApiPropertyOptional({ description: 'A branch id, or "none".' })
  @IsOptional()
  @IsString()
  @Matches(/^(none|[0-9a-f-]{36})$/i)
  branchId?: string;
}
