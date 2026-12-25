import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDefined,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  APPROVAL_CONDITION_OPS,
  APPROVER_TYPES,
  type ApprovalConditionOp,
  type ApproverType,
} from '@boilerplate/contracts';
import { ListQueryDto } from '../../common/query/list-query.dto';

// Bounds on what one request body may hold, not business rules.
const MAX_STEPS = 10;
const MAX_CONDITIONS = 10;
const MAX_HOURS = 24 * 90;

export class ConditionDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(64) field!: string;
  @ApiProperty({ enum: APPROVAL_CONDITION_OPS })
  @IsIn(APPROVAL_CONDITION_OPS)
  op!: ApprovalConditionOp;
  @ApiProperty({ description: 'A string, a number, or a list for `in`' })
  @IsDefined()
  value!: string | number | string[];
}

export class ApproverRuleDto {
  @ApiProperty({ enum: APPROVER_TYPES })
  @IsIn(APPROVER_TYPES)
  type!: ApproverType;

  @ApiPropertyOptional()
  @ValidateIf((o: ApproverRuleDto) => o.type === 'user')
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional()
  @ValidateIf((o: ApproverRuleDto) => o.type === 'role')
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  roleKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_STEPS)
  level?: number;
}

export class StepDto {
  @ApiProperty()
  @IsDefined()
  @ValidateNested()
  @Type(() => ApproverRuleDto)
  approver!: ApproverRuleDto;

  @ApiPropertyOptional({ type: [ConditionDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_CONDITIONS)
  @ValidateNested({ each: true })
  @Type(() => ConditionDto)
  when?: ConditionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_HOURS)
  remindAfterHours?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_HOURS)
  escalateAfterHours?: number;

  @ApiPropertyOptional()
  @ValidateIf((o: StepDto) => o.escalateAfterHours !== undefined)
  @IsDefined()
  @ValidateNested()
  @Type(() => ApproverRuleDto)
  escalateTo?: ApproverRuleDto;
}

export class ChainDto {
  @ApiProperty({ description: '<module>.<entity>, e.g. leave.request' })
  @Matches(/^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/)
  @MaxLength(64)
  subject!: string;

  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(128) name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  priority?: number;

  @ApiPropertyOptional({ type: [ConditionDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_CONDITIONS)
  @ValidateNested({ each: true })
  @Type(() => ConditionDto)
  conditions?: ConditionDto[];

  @ApiProperty({ type: [StepDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_STEPS)
  @ValidateNested({ each: true })
  @Type(() => StepDto)
  steps!: StepDto[];
}

export class ApprovalDecisionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class InboxQueryDto extends ListQueryDto {
  @ApiPropertyOptional({ description: 'Only this kind, e.g. leave.request' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  subject?: string;
}
