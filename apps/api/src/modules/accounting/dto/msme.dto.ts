import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional } from 'class-validator';
import { ListQueryDto } from '../../../core/common/query/list-query.dto';

export class MsmeDuesQueryDto extends ListQueryDto {
  @ApiPropertyOptional({ description: 'Today when left out.' })
  @IsOptional()
  @IsISO8601({ strict: true })
  asOf?: string;

  @ApiPropertyOptional({ description: 'Only bills past their last day.' })
  @IsOptional()
  @IsIn(['true', 'false'])
  late?: 'true' | 'false';
}
