import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsString,
  MaxLength,
} from 'class-validator';
import { WEBHOOK_EVENTS } from '@boilerplate/contracts';

export class CreateWebhookDto {
  @ApiProperty({ example: 'https://example.com/hooks' })
  @IsString()
  @MaxLength(500)
  url!: string;

  @ApiProperty({ enum: WEBHOOK_EVENTS, isArray: true })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsIn(WEBHOOK_EVENTS, { each: true })
  events!: string[];
}

export class UpdateWebhookDto {
  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;
}
