import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

class EntityDetailsDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]{3}$/, {
    message: 'gstin must be a 15 character GSTIN',
  })
  gstin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Z]{5}\d{4}[A-Z]$/, { message: 'panNumber must be a PAN' })
  panNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  jurisdictionCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(16)
  pinCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;
}

export class CreateLegalEntityDto extends EntityDetailsDto {
  @ApiProperty({ description: 'Short unique code. Fixed after creation.' })
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/, {
    message: 'code must be letters, digits, dash or underscore (max 32)',
  })
  code!: string;
}

export class UpdateLegalEntityDto extends PartialType(EntityDetailsDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
