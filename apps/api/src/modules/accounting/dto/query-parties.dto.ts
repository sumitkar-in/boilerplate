import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PARTY_REGISTRATION_TYPES } from '@boilerplate/contracts';
import { ListQueryDto } from '../../../core/common/query/list-query.dto';

/** The parties list: the shared search, filters, sort and paging, plus the registration type from the details table. */
export class QueryPartiesDto extends ListQueryDto {
  @ApiPropertyOptional({
    enum: [...PARTY_REGISTRATION_TYPES, 'none'],
    description:
      'A registration type, or "none" for parties that have not chosen one.',
  })
  @IsOptional()
  @IsIn([...PARTY_REGISTRATION_TYPES, 'none'])
  registrationType?: string;
}
