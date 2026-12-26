import { ApiProperty } from '@nestjs/swagger';
import { IsISO8601, Matches } from 'class-validator';
import { BranchFilter } from './branch-filter';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class DashboardQueryDto {
  @ApiProperty({ example: '2026-04-01' })
  @IsISO8601({ strict: true })
  @Matches(DATE)
  from!: string;

  @ApiProperty({ example: '2026-06-30' })
  @IsISO8601({ strict: true })
  @Matches(DATE)
  to!: string;

  @BranchFilter()
  branchId?: string;
}
