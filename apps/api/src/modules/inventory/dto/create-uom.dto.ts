import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';
import { MAX_QTY_SCALE } from '@boilerplate/contracts';
import { Code, Name } from './fields';

export class CreateUomDto {
  @ApiProperty({ example: 'KG' })
  @Code(16)
  code!: string;

  @ApiProperty({ example: 'Kilogram' })
  @Name(100)
  name!: string;

  @ApiPropertyOptional({ example: 'KGS', nullable: true })
  @IsOptional()
  @Code(8)
  uqc?: string | null;

  @ApiProperty({ description: 'Decimal places of quantities in this unit.' })
  @IsInt()
  @Min(0)
  @Max(MAX_QTY_SCALE)
  qtyScale!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
