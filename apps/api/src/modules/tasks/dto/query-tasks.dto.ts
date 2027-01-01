import {
  TASK_LIMITS,
  TASK_PRIORITIES,
  TASK_QUERY_LIMITS,
  TASK_STATUS_LIMITS,
  TASK_TYPES,
  type TaskPriority,
  type TaskStatus,
  type TaskType,
} from '@boilerplate/contracts';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { ListQueryDto } from '../../../core/common/query/list-query.dto';

const toList = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.split(',').filter(Boolean) : value;

const toBoolean = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export class QueryTasksDto extends ListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  projectId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sprintId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sectionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  componentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  milestoneId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  releaseId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  parentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(TASK_STATUS_LIMITS.keyLength)
  status?: TaskStatus;

  @ApiPropertyOptional({ enum: TASK_PRIORITIES })
  @IsOptional()
  @IsIn(TASK_PRIORITIES)
  priority?: TaskPriority;

  @ApiPropertyOptional({ enum: TASK_TYPES })
  @IsOptional()
  @IsIn(TASK_TYPES)
  type?: TaskType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assigneeId?: string;

  @ApiPropertyOptional({ description: 'Comma separated; any of them' })
  @IsOptional()
  @Transform(toList)
  @IsArray()
  @ArrayMaxSize(TASK_LIMITS.peoplePerTask)
  @IsUUID(undefined, { each: true })
  assigneeIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  watcherId?: string;

  @ApiPropertyOptional({ description: 'Only tasks tagged with this label' })
  @IsOptional()
  @IsString()
  @MaxLength(TASK_LIMITS.labelLength)
  label?: string;

  @ApiPropertyOptional({
    description: 'Query language, e.g. status:done -label:ui due<2026-02-01',
  })
  @IsOptional()
  @IsString()
  @MaxLength(TASK_QUERY_LIMITS.length)
  q?: string;

  @ApiPropertyOptional({ description: 'Tasks assigned to the current user' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  mine?: boolean;

  @ApiPropertyOptional({ description: 'Past due and not done' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  overdue?: boolean;

  @ApiPropertyOptional({ description: 'Only tasks in no sprint' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  backlog?: boolean;

  @ApiPropertyOptional({
    description: 'Archived tasks instead of current ones',
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  archived?: boolean;
}
