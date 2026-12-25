import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateDesignationDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(128) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdateDesignationDto extends PartialType(CreateDesignationDto) {}

export class CreateGradeDto extends CreateDesignationDto {
  @ApiProperty({ description: '1 is the most junior' })
  @IsInt()
  @Min(1)
  @Max(999)
  level!: number;
}
export class UpdateGradeDto extends PartialType(CreateGradeDto) {}
