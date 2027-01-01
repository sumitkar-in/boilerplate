import {
  TASK_INPUT_LIMITS,
  TASK_SPRINT_STATUSES,
  type TaskSprintStatus,
} from '@boilerplate/contracts';
import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { Trim } from './trim';

export class CreateTaskSprintDto {
  @ApiProperty()
  @IsUUID()
  projectId!: string;

  @ApiProperty({ example: 'Sprint 24.7' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(TASK_INPUT_LIMITS.sprintName)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(TASK_INPUT_LIMITS.sprintGoal)
  goal?: string;

  @ApiPropertyOptional({ enum: TASK_SPRINT_STATUSES, default: 'planned' })
  @IsOptional()
  @IsIn(TASK_SPRINT_STATUSES)
  status?: TaskSprintStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startDate?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string | null;
}

/** A sprint never changes project. */
export class UpdateTaskSprintDto extends PartialType(
  OmitType(CreateTaskSprintDto, ['projectId'] as const),
) {}

export class CloseTaskSprintDto {
  @ApiPropertyOptional({
    description: 'Sprint that receives unfinished tasks; backlog when empty',
  })
  @IsOptional()
  @IsUUID()
  carryOverSprintId?: string | null;
}
