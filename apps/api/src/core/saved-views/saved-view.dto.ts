import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsObject,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

const VIEW_KEY = /^[a-z0-9][a-z0-9.:-]{0,79}$/;

export class SavedViewKeyDto {
  @ApiProperty({ example: 'accounting.drafts' })
  @IsString()
  @Matches(VIEW_KEY)
  viewKey!: string;
}

export class SaveViewDto extends SavedViewKeyDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;

  @ApiProperty({ type: Object })
  @IsObject()
  state!: Record<string, unknown>;

  @ApiPropertyOptional({ description: 'Offer it to everyone in the company' })
  @IsOptional()
  @IsBoolean()
  shared?: boolean;
}
