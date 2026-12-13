import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
import { Code, Name } from './fields';

export class CreateWarehouseDto {
  @ApiProperty()
  @Code(32)
  code!: string;

  @ApiProperty()
  @Name(255)
  name!: string;

  @ApiProperty({ description: 'The branch that holds the stock.' })
  @IsUUID()
  branchId!: string;

  @ApiPropertyOptional({ enum: WAREHOUSE_TYPES_CHOOSABLE })
  @IsOptional()
  @IsIn(WAREHOUSE_TYPES_CHOOSABLE)
  warehouseType?: WarehouseType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(16)
  pinCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  contactPerson?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
