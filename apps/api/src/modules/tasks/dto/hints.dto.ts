import { TASK_LIMITS } from '@boilerplate/contracts';
import { IsString, IsUUID, MaxLength } from 'class-validator';

export class TaskHintsQueryDto {
  @IsUUID()
  projectId!: string;

  @IsString()
  @MaxLength(TASK_LIMITS.titleLength)
  title!: string;
}
