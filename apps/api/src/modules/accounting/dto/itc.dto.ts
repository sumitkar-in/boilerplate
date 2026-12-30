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
import { ListQueryDto } from '../../../core/common/query/list-query.dto';

export class ItcQueryDto extends ListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  to?: string;

  @ApiPropertyOptional({
    description:
      "Only credit on supplier bills left unpaid past the country's limit.",
  })
  @IsOptional()
  @IsIn(['true', 'false'])
  unpaid?: 'true' | 'false';
}

export class ItcReclaimDto {
  @ApiProperty()
  @Matches(/^[1-9]\d{0,14}$/)
  amountMinor!: string;

  @ApiProperty()
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  reason!: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  idempotencyKey!: string;
}

export class ItcReverseDto extends ItcReclaimDto {
  @ApiProperty()
  @IsUUID()
  expenseLedgerId!: string;
}
