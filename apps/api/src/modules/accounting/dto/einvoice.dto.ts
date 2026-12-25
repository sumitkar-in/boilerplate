import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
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
