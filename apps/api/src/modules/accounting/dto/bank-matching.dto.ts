import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';

export class BankMatchingDto {
  @ApiProperty({ description: 'Days apart a statement line and entry may be.' })
  @IsInt()
  @Min(0)
  @Max(31)
  days!: number;
}
