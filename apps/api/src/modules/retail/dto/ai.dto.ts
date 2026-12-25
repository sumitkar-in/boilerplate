import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsString, MaxLength, MinLength } from 'class-validator';

export class AskReportDto {
  @ApiProperty({ example: 'Which products sold most last month?' })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  question!: string;

  @ApiProperty({ description: "The reader's own calendar day." })
  @IsDateString()
  date!: string;
}

export class SummaryQueryDto {
  @ApiProperty({ description: "The reader's own calendar day." })
  @IsDateString()
  date!: string;
}
