import { ApiProperty } from '@nestjs/swagger';
import { CRM_ENTITY_TYPES } from '@boilerplate/contracts';
import { IsIn, IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateNoteDto {
  @ApiProperty({ example: 'Free text' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(10000)
  body!: string;

  @ApiProperty({ example: '' })
  @IsIn([...CRM_ENTITY_TYPES])
  entityType!: string;

  @ApiProperty({ example: '00000000-0000-4000-8000-000000000000' })
  @IsUUID()
  entityId!: string;
}
