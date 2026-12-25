import { ApiProperty } from '@nestjs/swagger';
import {
  ATTACHMENT_SUBJECTS,
  type AttachmentSubject,
} from '@boilerplate/contracts';
import { IsIn, IsUUID } from 'class-validator';

export class AttachmentSubjectDto {
  @ApiProperty({ enum: ATTACHMENT_SUBJECTS })
  @IsIn(ATTACHMENT_SUBJECTS)
  subjectType!: AttachmentSubject;

  @ApiProperty()
  @IsUUID()
  subjectId!: string;
}
