import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsOptional } from 'class-validator';
import { RECEIPT_WIDTHS } from '../domain/escpos';

export class ReceiptQueryDto {
  @ApiPropertyOptional({ enum: RECEIPT_WIDTHS })
  @IsOptional()
  @Type(() => Number)
  @IsIn(RECEIPT_WIDTHS)
  columns?: number;

  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  drawer?: string;
}
