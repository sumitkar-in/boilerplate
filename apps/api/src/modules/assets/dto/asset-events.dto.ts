import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

const MINOR = /^[1-9]\d{0,17}$/;

class AssetEventDto {
  @ApiProperty({ example: '2026-04-30' })
  @IsDateString({ strict: true })
  date!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(250)
  note?: string;
}

export class TransferAssetDto extends AssetEventDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  zoneId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  custodianEmployeeId?: string;
}

export class MaintenanceDto extends AssetEventDto {
  @ApiPropertyOptional({ description: 'What it cost; recorded, not posted.' })
  @IsOptional()
  @Matches(MINOR)
  amountMinor?: string;
}

export class ImpairmentDto extends AssetEventDto {
  @ApiProperty()
  @Matches(MINOR)
  amountMinor!: string;

  @ApiProperty({ description: 'The expense ledger the loss is charged to.' })
  @IsUUID()
  lossLedgerId!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  idempotencyKey!: string;
}
