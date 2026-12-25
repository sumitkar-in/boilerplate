import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsUUID,
} from 'class-validator';

export class GroupOrderDto {
  @ApiProperty({
    type: [String],
    description: 'Every child of one parent, in the order to show them.',
  })
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  ids!: string[];
}
