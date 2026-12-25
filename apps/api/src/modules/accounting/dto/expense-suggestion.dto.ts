import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class ExpenseSuggestionDto {
  @ApiProperty({ example: 'Electricity bill for December' })
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  text!: string;
}
