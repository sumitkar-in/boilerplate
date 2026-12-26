import { TASK_BASELINE_LIMITS } from '@boilerplate/contracts';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { Trim } from './trim';

export class CreateBaselineDto {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(TASK_BASELINE_LIMITS.name)
  name!: string;
}

export class PlanQueryDto {
  @IsOptional()
  @IsUUID()
  baselineId?: string;
}
