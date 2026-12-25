import {
  TASK_REPEAT_FREQUENCIES,
  TASK_REPEAT_LIMITS,
  type TaskRepeatFrequency,
} from '@boilerplate/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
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
} from 'class-validator';
import { Trim } from './trim';

export class SaveTemplateDto {
  @ApiProperty()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;
}

export class UseTaskTemplateDto {
  @ApiProperty()
  @IsUUID()
  projectId!: string;
}

export class CreateRecurrenceDto {
  @ApiProperty({ enum: TASK_REPEAT_FREQUENCIES })
  @IsIn(TASK_REPEAT_FREQUENCIES)
  frequency!: TaskRepeatFrequency;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(TASK_REPEAT_LIMITS.interval)
  every!: number;

  @ApiProperty({ format: 'date', description: 'First day a copy is made' })
  @IsDateString()
  startOn!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(TASK_REPEAT_LIMITS.dueInDays)
  dueInDays?: number | null;
}

export class UpdateRecurrenceDto {
  @ApiProperty()
  @IsBoolean()
  active!: boolean;
}
