import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CRM_ACTIVITY_TYPES, CRM_ENTITY_TYPES } from '@boilerplate/contracts';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateActivityDto {
  @ApiProperty({ example: '' })
  @IsIn([...CRM_ACTIVITY_TYPES])
  type!: string;

  @ApiProperty({ example: 'Example' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  subject!: string;

  @ApiPropertyOptional({ example: '2026-12-31T10:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  dueAt?: string;

  @ApiPropertyOptional({ example: 'false' })
  @IsOptional()
  @IsBoolean()
  done?: boolean;

  @ApiProperty({ example: '' })
  @IsIn([...CRM_ENTITY_TYPES])
  entityType!: string;

  @ApiProperty({ example: '00000000-0000-4000-8000-000000000000' })
  @IsUUID()
  entityId!: string;

  @ApiPropertyOptional({ example: '00000000-0000-4000-8000-000000000000' })
  @IsOptional()
  @IsUUID()
  ownerId?: string;
}
