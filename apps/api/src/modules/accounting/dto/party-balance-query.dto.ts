import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsISO8601, IsOptional, IsUUID, Matches } from 'class-validator';
import { ListQueryDto } from '../../../core/common/query/list-query.dto';
import { BranchFilter } from './branch-filter';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class PartyBalanceQueryDto extends ListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  asOf?: string;

  @BranchFilter()
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  partyId?: string;

  @ApiPropertyOptional({ description: 'Bill list only: a second date.' })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(DATE)
  compareTo?: string;
}
