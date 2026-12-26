import { TASK_WORKLOAD_WEEKS } from '@boilerplate/contracts';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, Max, Min } from 'class-validator';

export class WorkloadQueryDto {
  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(TASK_WORKLOAD_WEEKS.max)
  weeks?: number;
}
