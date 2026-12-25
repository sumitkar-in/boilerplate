import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { LOT_FIELD_KINDS, type LotFieldKind } from '@boilerplate/contracts';
import { IsMoneyMinor } from '../../../core/money';

export class CreateLotFieldDto {
  @ApiProperty({
    example: 'warranty',
    description: 'Key of the field in a lot.',
  })
  @Matches(/^[a-z][a-z0-9_]{0,31}$/)
  code!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  label!: string;

  @ApiProperty({ enum: LOT_FIELD_KINDS })
  @IsIn(LOT_FIELD_KINDS)
  kind!: LotFieldKind;
}

export class UpdateLotFieldDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  label?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateLotDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsMoneyMinor()
  salePriceMinor?: string | null;

  @ApiPropertyOptional({
    description: 'Second IMEI. It can be added later, but not changed.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  imei2?: string;

  @ApiPropertyOptional({ description: 'Values of the lot fields, by code.' })
  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown>;
}

export class LotSettingsDto {
  @ApiProperty({
    description: 'Lots expiring within this many days are near expiry.',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(730)
  nearExpiryDays!: number;
}

class Page {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit = 50;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset = 0;
}

export class LotListQueryDto extends Page {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  itemId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  search?: string;
}

export class AvailableLotsQueryDto {
  @ApiProperty()
  @IsUUID()
  itemId!: string;

  @ApiProperty()
  @IsUUID()
  warehouseId!: string;
}

export class NearExpiryQueryDto extends Page {
  @ApiPropertyOptional({
    description: 'Window in days; the tenant setting when left out.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(730)
  days?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  warehouseId?: string;
}
