import {
  TASK_STATUS_CATEGORIES,
  TASK_STATUS_LIMITS as L,
  TASK_STATUS_REQUIREMENTS,
  type TaskStatusCategory,
  type TaskStatusRequirement,
} from '@boilerplate/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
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
} from 'class-validator';
import { Trim } from './trim';

export class CreateTaskStatusDto {
  @ApiProperty()
  @IsUUID()
  projectId!: string;

  @ApiProperty()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(L.nameLength)
  name!: string;

  @ApiProperty({ enum: TASK_STATUS_CATEGORIES })
  @IsIn(TASK_STATUS_CATEGORIES)
  category!: TaskStatusCategory;
}

export class UpdateTaskStatusDto {
  @ApiPropertyOptional()
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  requiresApproval?: boolean;

  @ApiPropertyOptional()
  @ValidateIf((_, v) => v !== undefined)
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(L.nameLength)
  name?: string;

  @ApiPropertyOptional({ enum: TASK_STATUS_CATEGORIES })
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(TASK_STATUS_CATEGORIES)
  category?: TaskStatusCategory;

  @ApiPropertyOptional()
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(0)
  @Max(L.perProject)
  position?: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(L.wip)
  wipLimit?: number | null;

  @ApiPropertyOptional({ nullable: true, type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(L.perProject)
  @IsString({ each: true })
  @MaxLength(L.keyLength, { each: true })
  allowedTo?: string[] | null;

  @ApiPropertyOptional({ enum: TASK_STATUS_REQUIREMENTS, isArray: true })
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayUnique()
  @IsIn(TASK_STATUS_REQUIREMENTS, { each: true })
  requirements?: TaskStatusRequirement[];
}
