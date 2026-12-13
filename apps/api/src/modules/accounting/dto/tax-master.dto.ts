import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

export const HSN_KINDS = ['hsn', 'sac'] as const;

export class CreateHsnCodeDto {
  @ApiProperty({
    enum: HSN_KINDS,
    description: 'hsn for goods, sac for services.',
  })
  @IsIn(HSN_KINDS)
  kind!: (typeof HSN_KINDS)[number];

  @ApiProperty({ example: '1006' })
  @Matches(/^[0-9]{2,8}$/, { message: 'code must be 2 to 8 digits' })
  code!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  description!: string;

  @ApiPropertyOptional({
    description: 'The tax code this classification normally takes.',
  })
  @IsOptional()
  @IsUUID()
  taxCodeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

/** Kind and code are fixed: items refer to them. */
export class UpdateHsnCodeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  taxCodeId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateUqcDto {
  @ApiProperty({ example: 'KGS' })
  @Matches(/^[A-Z]{2,8}$/, { message: 'code must be 2 to 8 capital letters' })
  code!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateUqcDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
