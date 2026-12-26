import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsISO8601, MaxLength } from 'class-validator';

export class DelegationDto {
  @ApiProperty({ description: 'A member of this organisation.' })
  @IsEmail()
  @MaxLength(320)
  toEmail!: string;

  @ApiProperty() @IsISO8601({ strict: true }) startsAt!: string;

  @ApiProperty() @IsISO8601({ strict: true }) endsAt!: string;
}
