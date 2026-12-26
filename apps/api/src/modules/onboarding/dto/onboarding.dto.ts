import {
  ONBOARDING_ASSIGNEES,
  ONBOARDING_LETTER_KINDS,
  ONBOARDING_POLICY_KINDS,
  ONBOARDING_REVIEW_DECISIONS,
  ONBOARDING_TASK_KINDS,
  ONBOARDING_TASK_STATUSES,
  type OnboardingAssignee,
  type OnboardingLetterKind,
  type OnboardingPolicyKind,
  type OnboardingReviewDecision,
  type OnboardingTaskKind,
  type OnboardingTaskStatus,
} from '@boilerplate/contracts';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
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

export class TemplateStepDto {
  @IsString() @IsNotEmpty() @MaxLength(255) title!: string;
  @IsIn(ONBOARDING_TASK_KINDS) kind!: OnboardingTaskKind;
  @IsIn(ONBOARDING_ASSIGNEES) assignedTo!: OnboardingAssignee;
  @IsInt() @Min(-365) @Max(365) dueDays!: number;
  @IsOptional() @IsBoolean() isRequired?: boolean;
}

export class TemplateDto {
  @IsString() @IsNotEmpty() @MaxLength(255) name!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => TemplateStepDto)
  tasks!: TemplateStepDto[];
}

export class StartJourneyDto {
  @IsUUID() employeeId!: string;
  @IsUUID() templateId!: string;
  /** Defaults to the joining date on the People profile. */
  @IsOptional() @IsDateString({ strict: true }) joiningDate?: string;
}

export class UpdateTaskDto {
  @IsOptional() @IsIn(ONBOARDING_TASK_STATUSES) status?: OnboardingTaskStatus;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  assigneeUserId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsDateString()
  startsAt?: string | null;
}

export class SessionDto {
  @IsDateString() startsAt!: string;
  @IsDateString() endsAt!: string;
  @IsOptional() @IsString() @MaxLength(512) location?: string;

  /** Who attends besides the new joiner. */
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID(undefined, { each: true })
  attendeeUserIds!: string[];
}

export class LetterTemplateDto {
  @IsIn(ONBOARDING_LETTER_KINDS) kind!: OnboardingLetterKind;
  @IsString() @IsNotEmpty() @MaxLength(255) name!: string;
  @IsString() @IsNotEmpty() @MaxLength(20000) body!: string;
}

export class IssueLetterDto {
  @IsUUID() templateId!: string;
  @IsUUID() employeeId!: string;
  /** What this one letter says, filling {{details}}. */
  @IsOptional() @IsString() @MaxLength(5000) details?: string;
}

export class PolicyDto {
  @IsIn(ONBOARDING_POLICY_KINDS) kind!: OnboardingPolicyKind;
  @IsString() @IsNotEmpty() @MaxLength(255) title!: string;
  @IsString() @IsNotEmpty() @MaxLength(50000) body!: string;
}

/** Typing one's name is the recorded acceptance; it is not a certified electronic signature. */
export class AcceptDto {
  @IsString() @IsNotEmpty() @MaxLength(255) name!: string;
}

export class ReviewDto {
  @IsIn(ONBOARDING_REVIEW_DECISIONS) decision!: OnboardingReviewDecision;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
