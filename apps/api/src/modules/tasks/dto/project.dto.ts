import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Trim } from './trim';

export class CreateTaskProjectDto {
  @ApiProperty({ example: 'Website Services' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name!: string;

  @ApiProperty({ example: 'WS' })
  @IsString()
  @MaxLength(12)
  @Matches(/^[A-Z][A-Z0-9]*$/, {
    message:
      'code must use uppercase letters and numbers, starting with a letter',
  })
  code!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(2000)
  description?: string;
}

export class UpdateTaskProjectDto extends PartialType(CreateTaskProjectDto) {}
