import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class QualificationDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  qualification!: string;
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  institution!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1900)
  @Max(2200)
  completedYear?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  grade?: string;
}

export class ExperienceDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) employer!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(128) title!: string;
  @ApiProperty() @IsDateString({ strict: true }) fromDate!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  toDate?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  summary?: string;
}

export class NoteDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(2000) note!: string;
}
