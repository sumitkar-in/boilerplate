import { BranchFilter } from './branch-filter';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class BillsQueryDto {
  @BranchFilter()
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  partyId?: string;

  @ApiPropertyOptional({ enum: ['receivable', 'payable'] })
  @IsOptional()
  @IsIn(['receivable', 'payable'])
  direction?: 'receivable' | 'payable';

  @ApiPropertyOptional({
    enum: ['all', 'open', 'settled', 'reversed'],
    default: 'all',
    description:
      'open: still outstanding. settled: fully allocated. reversed: its voucher was reversed.',
  })
  @IsOptional()
  @IsIn(['all', 'open', 'settled', 'reversed'])
  status?: 'all' | 'open' | 'settled' | 'reversed';

  @ApiPropertyOptional({ default: 50, maximum: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number = 50;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number = 0;
}

export class SettlementsQueryDto {
  @BranchFilter()
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  partyId?: string;

  @ApiPropertyOptional({ enum: ['receivable', 'payable'] })
  @IsOptional()
  @IsIn(['receivable', 'payable'])
  direction?: 'receivable' | 'payable';

  @ApiPropertyOptional({
    description:
      'true lists fully applied settlements too; default is only those with an unapplied amount.',
  })
  @IsOptional()
  @IsIn(['true', 'false'])
  all?: 'true' | 'false';

  @ApiPropertyOptional({
    enum: ['unapplied', 'applied', 'all'],
    description:
      'unapplied: something left to apply (default). applied: something already applied to a bill. Wins over `all`.',
  })
  @IsOptional()
  @IsIn(['unapplied', 'applied', 'all'])
  show?: 'unapplied' | 'applied' | 'all';

  @ApiPropertyOptional({
    description: 'true keeps only money paid or received, not credit notes.',
  })
  @IsOptional()
  @IsIn(['true', 'false'])
  advances?: 'true' | 'false';

  @ApiPropertyOptional({ default: 50, maximum: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number = 50;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number = 0;
}
