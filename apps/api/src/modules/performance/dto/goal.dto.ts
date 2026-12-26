import {
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  GOAL_KINDS,
  GOAL_STATUSES,
  type GoalKind,
  type GoalStatus,
} from '@boilerplate/contracts';

export class GoalChangesDto {
  @IsOptional() @IsIn(GOAL_KINDS) kind?: GoalKind;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsString() @MaxLength(24) unit?: string;
  @IsOptional() @IsNumber() startValue?: number;
  @IsOptional() @IsNumber() targetValue?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100) weight?: number;
  @IsOptional() @IsDateString() dueOn?: string;
  @IsOptional() @IsIn(GOAL_STATUSES) status?: GoalStatus;
}

export class NewGoalDto extends GoalChangesDto {
  @IsString() @MinLength(1) @MaxLength(200) declare title: string;
  @IsOptional() @IsUUID() parentId?: string;
}

export class NewGoalForDto extends NewGoalDto {
  @IsUUID() employeeId!: string;
}

export class GoalProgressDto {
  @IsNumber() value!: number;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}
