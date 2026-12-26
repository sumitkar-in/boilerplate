import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  RECURRING_FREQUENCIES,
  type RecurringFrequency,
} from '@boilerplate/contracts';
import {
  IsBoolean,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class UpdateRecurringDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ enum: RECURRING_FREQUENCIES })
  @IsOptional()
  @IsIn(RECURRING_FREQUENCIES)
  frequency?: RecurringFrequency;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  endDate?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoPost?: boolean;
}

export class RecurringDto {
  @ApiProperty({ description: 'The draft whose contents repeat.' })
  @IsUUID()
  draftId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ enum: RECURRING_FREQUENCIES })
  @IsIn(RECURRING_FREQUENCIES)
  frequency!: RecurringFrequency;

  @ApiProperty({ description: 'First date an entry is made for.' })
  @IsISO8601({ strict: true })
  @Matches(DATE)
  startDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  endDate?: string;

  @ApiPropertyOptional({
    description:
      'Post each entry, or send it for approval where needed, instead of leaving a draft.',
  })
  @IsOptional()
  @IsBoolean()
  autoPost?: boolean;
}
