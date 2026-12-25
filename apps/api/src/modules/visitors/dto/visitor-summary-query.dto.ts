import { ApiProperty } from '@nestjs/swagger';
import { IsISO8601 } from 'class-validator';

export class VisitorSummaryQueryDto {
  @ApiProperty({
    description: 'Start of the caller\'s day, for "checked out today"',
  })
  @IsISO8601()
  since!: string;
}
