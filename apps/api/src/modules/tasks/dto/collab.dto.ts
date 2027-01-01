import {
  TASK_INPUT_LIMITS,
  TASK_LIMITS,
  TASK_LINK_TYPES,
  type TaskLinkType,
} from '@boilerplate/contracts';
import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  IsISO8601,
  IsBoolean,
} from 'class-validator';
import { Trim } from './trim';

export class TaskCommentDto {
  @ApiProperty({ example: 'I can pick this up after QA.' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(TASK_LIMITS.commentLength)
  body!: string;

  /** Employees mentioned in the comment. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(TASK_LIMITS.peoplePerTask)
  @IsUUID(undefined, { each: true })
  mentionIds?: string[];

  /** The comment being replied to; only read when a comment is added. */
  @IsOptional()
  @IsUUID()
  parentId?: string;
}

export class TaskLinkDto {
  @IsUUID()
  targetTaskId!: string;

  @IsIn(TASK_LINK_TYPES)
  type!: TaskLinkType;
}

export class TaskTimeLogDto {
  @IsInt()
  @Min(1)
  @Max(TASK_LIMITS.minutes)
  minutes!: number;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(TASK_INPUT_LIMITS.timeNote)
  note?: string;

  @IsDateString()
  spentOn!: string;

  @IsOptional()
  @IsBoolean()
  billable?: boolean;
}

export class TaskReminderDto {
  @ApiProperty({ format: 'date-time' })
  @IsISO8601({ strict: true })
  remindAt!: string;
}
