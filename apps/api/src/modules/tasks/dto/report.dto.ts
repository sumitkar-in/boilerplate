import { TASK_REPORT_DAYS } from '@boilerplate/contracts';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class TaskReportQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(TASK_REPORT_DAYS.min)
  @Max(TASK_REPORT_DAYS.max)
  days?: number;
}
