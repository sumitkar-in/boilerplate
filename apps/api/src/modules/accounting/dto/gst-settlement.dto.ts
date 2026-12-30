import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const GSTIN = /^\d{2}[A-Z0-9]{13}$/;
const MINOR = /^\d{1,15}$/;

export class GstPeriodDto {
  @ApiProperty({ description: 'Return month, YYYY-MM.' })
  @Matches(PERIOD)
  period!: string;

  @ApiPropertyOptional({ description: "Defaults to the company's GSTIN." })
  @IsOptional()
  @Matches(GSTIN)
  gstin?: string;

  @ApiPropertyOptional({
    description:
      'Use only credit that an imported GSTR-2B offers; the rest is held.',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value,
  )
  @IsBoolean()
  matchedOnly?: boolean;
}

export class GstSettleDto extends GstPeriodDto {
  @ApiProperty()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  date!: string;

  @ApiProperty({ description: 'Bank or cash ledger the cash is paid from.' })
  @IsUUID()
  paidFromLedgerId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(MINOR)
  interestMinor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(MINOR)
  lateFeeMinor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  chargesLedgerId?: string;
}

export class GstFilingDto extends GstPeriodDto {
  @ApiProperty()
  @IsIn(['gstr1', 'gstr3b'])
  returnType!: 'gstr1' | 'gstr3b';

  @ApiProperty()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  filedOn!: string;

  @ApiPropertyOptional({ description: 'Acknowledgement reference.' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  reference?: string;
}
