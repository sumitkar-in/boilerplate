import { TASK_PROJECT_MEMBER_LIMIT } from '@boilerplate/contracts';
import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsUUID } from 'class-validator';

export class SetTaskAccessDto {
  @ApiProperty()
  @IsBoolean()
  restricted!: boolean;

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(TASK_PROJECT_MEMBER_LIMIT)
  @IsUUID(undefined, { each: true })
  userIds!: string[];
}
