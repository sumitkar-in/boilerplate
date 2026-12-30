import { DISPOSAL_METHODS, type DisposalMethod } from '@boilerplate/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsMoneyMinor } from '../../../core/money';

export class CapitaliseDto {
  @ApiProperty({
    description: 'The day depreciation starts, counted in.',
    example: '2026-04-01',
  })
  @IsDateString({ strict: true })
  startDate!: string;
}

export class RunDepreciationDto {
  @ApiProperty({
    description: 'Depreciate every active asset through this day.',
    example: '2026-04-30',
  })
  @IsDateString({ strict: true })
  periodEnd!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  idempotencyKey!: string;
}

export class DisposeDto {
  @ApiProperty({ enum: DISPOSAL_METHODS })
  @IsIn(DISPOSAL_METHODS)
  method!: DisposalMethod;

  @ApiProperty({ example: '2026-09-30' })
  @IsDateString({ strict: true })
  disposedOn!: string;

  @ApiPropertyOptional({
    description: 'Proceeds in minor units; nil for a scrap or write off.',
  })
  @IsOptional()
  @IsMoneyMinor()
  proceedsMinor?: string;

  @ApiPropertyOptional({
    description:
      'The bank, cash or receivable ledger the proceeds go to; needed when there are proceeds.',
  })
  @IsOptional()
  @IsUUID()
  proceedsLedgerId?: string;

  @ApiPropertyOptional({
    description:
      'The GST on the sale, charged on top of the proceeds and listed in the returns.',
  })
  @IsOptional()
  @IsUUID()
  taxCodeId?: string;

  @ApiPropertyOptional({
    description: 'The customer it was sold to; without one the sale is local.',
  })
  @IsOptional()
  @IsUUID()
  partyId?: string;

  @ApiPropertyOptional({ example: '8471' })
  @IsOptional()
  @Matches(/^\d{4,8}$/)
  hsnCode?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  idempotencyKey!: string;
}

export class UpdateAssetsSettingsDto {
  @ApiPropertyOptional({
    description: 'A depreciation run then needs a second person.',
  })
  @IsOptional()
  @IsBoolean()
  depreciationApproval?: boolean;

  @ApiPropertyOptional({
    description: 'Where the gain or loss on a disposal goes.',
  })
  @IsOptional()
  @IsUUID()
  gainLossLedgerId?: string;

  @ApiPropertyOptional({
    enum: ['HALF_UP', 'HALF_EVEN', 'HALF_DOWN', 'UP', 'DOWN'],
  })
  @IsOptional()
  @IsIn(['HALF_UP', 'HALF_EVEN', 'HALF_DOWN', 'UP', 'DOWN'])
  roundingMode?: 'HALF_UP' | 'HALF_EVEN' | 'HALF_DOWN' | 'UP' | 'DOWN';

  @ApiPropertyOptional({
    description: 'Auto-generate Asset IDs using NumberingService.',
  })
  @IsOptional()
  @IsBoolean()
  autoGenerateId?: boolean;

  @ApiPropertyOptional({ example: 'ASCH' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(16)
  idPrefix?: string;

  @ApiPropertyOptional({ example: 6 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  idPadding?: number;
}
