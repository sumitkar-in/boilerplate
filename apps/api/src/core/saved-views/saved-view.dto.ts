import { ApiProperty } from '@nestjs/swagger';
import {
  IsNotEmpty,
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
}
