import {
  TASK_EXPORT_FORMATS,
  TASK_REPEAT_FREQUENCIES,
  type TaskExportFormat,
  type TaskRepeatFrequency,
} from '@boilerplate/contracts';
import { IsIn, IsOptional, IsUUID } from 'class-validator';

export class CreateExportScheduleDto {
  @IsOptional()
  @IsUUID()
  projectId?: string;

  @IsIn(TASK_EXPORT_FORMATS)
  format!: TaskExportFormat;

  @IsIn(TASK_REPEAT_FREQUENCIES)
  frequency!: TaskRepeatFrequency;
}
