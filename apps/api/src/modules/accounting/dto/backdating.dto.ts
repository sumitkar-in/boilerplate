import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min, ValidateIf } from 'class-validator';

export class BackdatingDto {
  @ApiProperty({
    nullable: true,
    description: 'Days a voucher may be dated back; null for no limit.',
  })
  @ValidateIf((o: BackdatingDto) => o.days !== null)
  @IsInt()
  @Min(0)
  @Max(3660)
  days!: number | null;
}
