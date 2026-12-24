import {
  TASK_LIMITS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskPriority,
  type TaskStatus,
} from '@boilerplate/contracts';
import { PartialType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { CreateTaskDto } from './create-task.dto';

export class UpdateTaskDto extends PartialType(CreateTaskDto) {}

export class BulkTaskIdsDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(TASK_LIMITS.bulkSize)
  @IsUUID(undefined, { each: true })
  ids!: string[];
}

export class BulkUpdateTasksDto extends BulkTaskIdsDto {
  @IsOptional()
  @IsIn(TASK_STATUSES)
  status?: TaskStatus;

  @IsOptional()
  @IsIn(TASK_PRIORITIES)
  priority?: TaskPriority;

  @IsOptional()
  @IsUUID()
  sprintId?: string | null;

  @IsOptional()
  @IsUUID()
  primaryAssigneeId?: string | null;
}

export class MoveTaskDto {
  @IsIn(TASK_STATUSES)
  status!: TaskStatus;

  /** Card that ends up directly above the moved one. */
  @IsOptional()
  @IsUUID()
  afterId?: string;

  /** Card that ends up directly below the moved one. */
  @IsOptional()
  @IsUUID()
  beforeId?: string;
}

export class ImportTasksDto {
  @IsUUID()
  projectId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(TASK_LIMITS.csvBytes)
  csv!: string;
}
