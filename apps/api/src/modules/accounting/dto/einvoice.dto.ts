import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class EinvoiceSubmitDto {
  @ApiProperty({ enum: ['einvoice', 'ewaybill'] })
  @IsIn(['einvoice', 'ewaybill'])
  type!: 'einvoice' | 'ewaybill';

  @ApiPropertyOptional({ description: 'Distance in km, for an e-way bill.' })
  @ValidateIf((o: EinvoiceSubmitDto) => o.type === 'ewaybill')
  @IsInt()
  @Min(0)
  @Max(4000)
  distanceKm?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z0-9]{4,15}$/i)
  vehicleNo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^[0-9A-Z]{15}$/i)
  transporterId?: string;
}

/** The portal's codes: 1 duplicate, 2 data entry mistake, 3 order cancelled, 4 other. */
export const IRN_CANCEL_REASONS = ['1', '2', '3', '4'] as const;

export class EinvoiceCancelDto {
  @ApiPropertyOptional({
    enum: ['einvoice', 'ewaybill'],
    description: 'What to cancel; the IRN when left out.',
  })
  @IsOptional()
  @IsIn(['einvoice', 'ewaybill'])
  type?: 'einvoice' | 'ewaybill';

  @ApiProperty({ enum: IRN_CANCEL_REASONS })
  @IsIn(IRN_CANCEL_REASONS)
  reasonCode!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  remarks!: string;
}
