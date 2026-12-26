import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  REVIEW_CADENCES,
  type AssessorKind,
  type ReviewCadence,
} from '@boilerplate/contracts';

export class NewCycleDto {
  @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @IsIn(REVIEW_CADENCES) cadence!: ReviewCadence;
  @IsDateString() periodFrom!: string;
  @IsDateString() periodTo!: string;
}

export class CompetencyDto {
  @IsString() @MinLength(1) @MaxLength(96) name!: string;
}

export class CompetencyStateDto {
  @IsBoolean() active!: boolean;
}

export class RatingLevelDto {
  @IsInt() @Min(1) @Max(10) score!: number;
  @IsString() @MinLength(1) @MaxLength(64) label!: string;
}

export class RatingScaleDto {
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => RatingLevelDto)
  levels!: RatingLevelDto[];
}

export class RatingDto {
  @IsUUID() competencyId!: string;
  @IsInt() @Min(1) @Max(10) score!: number;
}

export class AssessmentDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => RatingDto)
  ratings!: RatingDto[];
  @IsOptional() @IsString() @MaxLength(4000) comment?: string;
  /** Submitting locks it. */
  @IsOptional() @IsBoolean() submit?: boolean;
}

export class ReviewerDto {
  @IsUUID() employeeId!: string;
  @IsIn(['peer', 'report']) kind!: Extract<AssessorKind, 'peer' | 'report'>;
}
