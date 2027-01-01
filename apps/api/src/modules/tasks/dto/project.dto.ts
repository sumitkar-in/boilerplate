import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsIn,
  IsNotEmpty,
  IsUUID,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  TASK_PROJECT_ROLES,
  TASK_INPUT_LIMITS,
  TASK_PROJECT_VISIBILITIES,
  type TaskProjectRole,
  type TaskProjectVisibility,
} from '@boilerplate/contracts';
import { Trim } from './trim';

export class CreateTaskProjectDto {
  @ApiProperty({ example: 'Website Services' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(TASK_INPUT_LIMITS.projectName)
  name!: string;

  @ApiProperty({ example: 'WS' })
  @IsString()
  @MaxLength(TASK_INPUT_LIMITS.projectCode)
  @Matches(/^[A-Z][A-Z0-9]*$/, {
    message:
      'code must use uppercase letters and numbers, starting with a letter',
  })
  code!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(TASK_INPUT_LIMITS.projectDescription)
  description?: string;

  @ApiPropertyOptional({
    description: 'Projects of one folder are listed together',
  })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(TASK_INPUT_LIMITS.projectFolder)
  folder?: string;

  @ApiPropertyOptional({ enum: TASK_PROJECT_VISIBILITIES })
  @IsOptional()
  @IsIn(TASK_PROJECT_VISIBILITIES)
  visibility?: TaskProjectVisibility;
}

export class UpdateTaskProjectDto extends PartialType(CreateTaskProjectDto) {}

export class SetTaskProjectMemberDto {
  @ApiProperty()
  @IsUUID()
  userId!: string;

  @ApiProperty({ enum: TASK_PROJECT_ROLES })
  @IsIn(TASK_PROJECT_ROLES)
  role!: TaskProjectRole;
}

export class SetTaskProjectGroupDto {
  @ApiProperty()
  @IsUUID()
  groupId!: string;

  @ApiProperty({ enum: TASK_PROJECT_ROLES })
  @IsIn(TASK_PROJECT_ROLES)
  role!: TaskProjectRole;
}
