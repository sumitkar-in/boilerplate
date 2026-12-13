import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  WAREHOUSE_TYPES_CHOOSABLE,
  type WarehouseType,
} from '@boilerplate/contracts';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { Code, IfSent, Name } from './fields';

export class UpdateWarehouseDto {
  @ApiPropertyOptional()
  @IfSent()
  @Code(32)
  code?: string;

  @ApiPropertyOptional()
  @IfSent()
  @Name(255)
  name?: string;

  @ApiPropertyOptional()
  @IfSent()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ enum: WAREHOUSE_TYPES_CHOOSABLE })
  @IsOptional()
  @IsIn(WAREHOUSE_TYPES_CHOOSABLE)
  warehouseType?: WarehouseType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  address?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(16)
  pinCode?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  contactPerson?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string | null;

  @ApiPropertyOptional()
  @IfSent()
  @IsBoolean()
  isDefault?: boolean;

  @ApiPropertyOptional()
  @IfSent()
  @IsBoolean()
  isActive?: boolean;
}
