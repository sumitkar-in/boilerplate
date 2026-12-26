import {
  HELPDESK_CATEGORIES,
  HELPDESK_KINDS,
  HELPDESK_PRIORITIES,
  HELPDESK_STATUSES,
  type HelpdeskCategory,
  type HelpdeskKind,
  type HelpdeskPriority,
  type HelpdeskStatus,
} from '@boilerplate/contracts';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ListQueryDto } from '../../../core/common/query/list-query.dto';

export class TicketQueryDto extends ListQueryDto {
  @IsOptional() @IsIn(HELPDESK_STATUSES) status?: HelpdeskStatus;
}

export class NewTicketDto {
  @IsIn(HELPDESK_KINDS) kind!: HelpdeskKind;
  @IsIn(HELPDESK_CATEGORIES) category!: HelpdeskCategory;
  @IsString() @IsNotEmpty() @MaxLength(200) subject!: string;
  @IsString() @IsNotEmpty() @MaxLength(4000) body!: string;
}

export class ReplyDto {
  @IsString() @IsNotEmpty() @MaxLength(4000) body!: string;
}

export class StaffReplyDto extends ReplyDto {
  @IsOptional() @IsBoolean() internal?: boolean;
}

export class TicketUpdateDto {
  @IsOptional() @IsIn(HELPDESK_STATUSES) status?: HelpdeskStatus;
  @IsOptional() @IsIn(HELPDESK_PRIORITIES) priority?: HelpdeskPriority;
  /** Take the ticket yourself, or release it. */
  @IsOptional() @IsBoolean() mine?: boolean;
}
