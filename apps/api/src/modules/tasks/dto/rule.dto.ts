import {
  TASK_ASSIGN_STRATEGIES,
  TASK_NOTIFY_TARGETS,
  TASK_PRIORITIES,
  TASK_RULE_ACTIONS,
  TASK_RULE_LIMITS as L,
  TASK_RULE_TRIGGERS,
  TASK_TYPES,
  type TaskAssignStrategy,
  type TaskNotifyTarget,
  type TaskPriority,
  type TaskRuleActionType,
  type TaskRuleTrigger,
  type TaskType,
} from '@boilerplate/contracts';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class RuleConditionsDto {
  @IsOptional() @IsIn(TASK_PRIORITIES) priority?: TaskPriority;
  @IsOptional() @IsIn(TASK_TYPES) type?: TaskType;
  @IsOptional() @IsString() @MaxLength(64) label?: string;
  @IsOptional() @IsBoolean() unassigned?: boolean;
}

export class RuleActionDto {
  @IsIn(TASK_RULE_ACTIONS)
  type!: TaskRuleActionType;

  @ValidateIf((a: RuleActionDto) => a.type === 'set_status')
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  status?: string;

  @ValidateIf((a: RuleActionDto) => a.type === 'set_priority')
  @IsIn(TASK_PRIORITIES)
  priority?: TaskPriority;

  @ValidateIf((a: RuleActionDto) => a.type === 'add_label')
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  label?: string;

  @ValidateIf((a: RuleActionDto) => a.type === 'assign')
  @IsIn(TASK_ASSIGN_STRATEGIES)
  strategy?: TaskAssignStrategy;

  @ValidateIf((a: RuleActionDto) => a.strategy === 'person')
  @IsUUID()
  employeeId?: string;

  @ValidateIf((a: RuleActionDto) => a.type === 'notify')
  @IsIn(TASK_NOTIFY_TARGETS)
  to?: TaskNotifyTarget;
}

export class SaveRuleDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;

  @IsIn(TASK_RULE_TRIGGERS)
  trigger!: TaskRuleTrigger;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  triggerStatus?: string;

  @ValidateIf((r: SaveRuleDto) => r.trigger === 'in_status_for')
  @IsInt()
  @Min(1)
  @Max(L.hours)
  triggerHours?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => RuleConditionsDto)
  conditions?: RuleConditionsDto;

  @IsDefined()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(L.actions)
  @ValidateNested({ each: true })
  @Type(() => RuleActionDto)
  actions!: RuleActionDto[];

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}
