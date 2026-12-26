import {
  TASK_PRIORITIES,
  TASK_REQUEST_LIMITS,
  TASK_REQUEST_STATUSES,
  type TaskPriority,
  type TaskRequestStatus,
} from '@boilerplate/contracts';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { ListQueryDto } from '../../../core/common/query/list-query.dto';
import { Trim } from './trim';

export class CreateRequestDto {
  @IsUUID()
  projectId!: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(TASK_REQUEST_LIMITS.title)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(TASK_REQUEST_LIMITS.details)
  details?: string;
}

export class QueryRequestsDto extends ListQueryDto {
  /** A project's queue; without it, the requests you made. */
  @IsOptional()
  @IsUUID()
  projectId?: string;

  @IsOptional()
  @IsIn(TASK_REQUEST_STATUSES)
  status?: TaskRequestStatus;
}

export class AcceptRequestDto {
  @IsOptional()
  @IsIn(TASK_PRIORITIES)
  priority?: TaskPriority;
}

export class DeclineRequestDto {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(TASK_REQUEST_LIMITS.note)
  note!: string;
}
