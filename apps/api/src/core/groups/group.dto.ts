import {
  USER_GROUP_MEMBER_LIMIT,
  USER_GROUP_NAME_LENGTH,
} from '@boilerplate/contracts';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class UserGroupDto {
  @ApiProperty()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(USER_GROUP_NAME_LENGTH)
  name!: string;
}

export class UserGroupMembersDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(USER_GROUP_MEMBER_LIMIT)
  @IsUUID(undefined, { each: true })
  userIds!: string[];
}
