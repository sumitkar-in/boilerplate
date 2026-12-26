import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional, IsUUID, Matches } from 'class-validator';
import { BranchFilter } from './branch-filter';
import { ListQueryDto } from '../../../core/common/query/list-query.dto';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class RegisterQueryDto extends ListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  partyId?: string;

  @BranchFilter()
  branchId?: string;

  @ApiPropertyOptional({ description: 'Only credit or debit notes.' })
  @IsOptional()
  @IsIn(['true', 'false'])
  notesOnly?: 'true' | 'false';
}
