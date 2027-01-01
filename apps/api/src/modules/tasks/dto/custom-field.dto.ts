import {
  TASK_CUSTOM_FIELD_TYPES,
  TASK_INPUT_LIMITS,
  type TaskCustomFieldType,
} from '@boilerplate/contracts';
import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { Trim } from './trim';

export class CreateTaskCustomFieldDto {
  @ApiProperty()
  @IsUUID()
  projectId!: string;

  @ApiProperty({ example: 'Environment' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(TASK_INPUT_LIMITS.fieldLabel)
  label!: string;

  @ApiPropertyOptional({ enum: TASK_CUSTOM_FIELD_TYPES, default: 'text' })
  @IsOptional()
  @IsIn(TASK_CUSTOM_FIELD_TYPES)
  type?: TaskCustomFieldType;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(255, { each: true })
  options?: string[];
}

export class UpdateTaskCustomFieldDto extends PartialType(
  OmitType(CreateTaskCustomFieldDto, ['projectId'] as const),
) {}
