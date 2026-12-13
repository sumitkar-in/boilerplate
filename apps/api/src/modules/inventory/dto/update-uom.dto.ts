import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';
import { MAX_QTY_SCALE } from '@boilerplate/contracts';
import { Code, IfSent, Name } from './fields';

export class UpdateUomDto {
  @ApiPropertyOptional()
  @IfSent()
  @Code(16)
  code?: string;

  @ApiPropertyOptional()
  @IfSent()
  @Name(100)
  name?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Code(8)
  uqc?: string | null;

  @ApiPropertyOptional()
  @IfSent()
  @IsInt()
  @Min(0)
  @Max(MAX_QTY_SCALE)
  qtyScale?: number;

  @ApiPropertyOptional()
  @IfSent()
  @IsBoolean()
  isActive?: boolean;
}
