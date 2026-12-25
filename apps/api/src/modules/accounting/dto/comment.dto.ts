import { ApiProperty } from '@nestjs/swagger';
import { COMMENT_MAX_CHARS } from '@boilerplate/contracts';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { AttachmentSubjectDto } from './attachment.dto';

export class CommentDto extends AttachmentSubjectDto {
  @ApiProperty({ maxLength: COMMENT_MAX_CHARS })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(COMMENT_MAX_CHARS)
  body!: string;
}
