import {
  TASK_LIMITS,
  TASK_PRIORITIES,
  TASK_STATUS_LIMITS,
  type TaskPriority,
  type TaskStatus,
} from '@boilerplate/contracts';
import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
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
  IsDateString,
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
  @IsString()
  @MaxLength(TASK_STATUS_LIMITS.keyLength)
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

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  reporterId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  sectionId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  componentId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  milestoneId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  releaseId?: string | null;

  @ApiPropertyOptional({ nullable: true, format: 'date' })
  @IsOptional()
  @IsDateString()
  startDate?: string | null;
}

export class RankTaskDto {
  /** Task that ends up directly above the moved one. */
  @IsOptional()
  @IsUUID()
  afterId?: string;

  @IsOptional()
  @IsUUID()
  beforeId?: string;
}

export class MoveTaskDto {
  @IsString()
  @MaxLength(TASK_STATUS_LIMITS.keyLength)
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
