import {
  TASK_PROJECT_HEALTH,
  TASK_UPDATE_LIMITS,
  type TaskProjectHealth,
} from '@boilerplate/contracts';
import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Trim } from './trim';

export class CreateProjectUpdateDto {
  @IsIn(TASK_PROJECT_HEALTH)
  health!: TaskProjectHealth;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(TASK_UPDATE_LIMITS.body)
  body!: string;
}
