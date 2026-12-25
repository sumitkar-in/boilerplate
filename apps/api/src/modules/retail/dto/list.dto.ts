import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { ListQueryDto } from '../../../core/common/query/list-query.dto';

export class BranchListQueryDto extends ListQueryDto {
  @ApiPropertyOptional({ description: 'Only documents of this branch.' })
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class BillListQueryDto extends BranchListQueryDto {
  @ApiPropertyOptional({ description: 'Only bills this person made.' })
  @IsOptional()
  @IsUUID()
  cashierId?: string;
}
