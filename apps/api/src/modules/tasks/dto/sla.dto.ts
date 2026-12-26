import { TASK_SLA_MAX_HOURS } from '@boilerplate/contracts';
import { IsInt, Max, Min, ValidateIf } from 'class-validator';

const set = (_: unknown, value: unknown) => value !== null;

export class SaveSlaDto {
  @ValidateIf(set)
  @IsInt()
  @Min(1)
  @Max(TASK_SLA_MAX_HOURS)
  decisionHours!: number | null;

  @ValidateIf(set)
  @IsInt()
  @Min(1)
  @Max(TASK_SLA_MAX_HOURS)
  finishHours!: number | null;
}
