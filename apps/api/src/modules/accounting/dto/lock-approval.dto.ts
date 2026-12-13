import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { MIN_REASON_LENGTH } from '../domain/period-lock';

export class SetLockApprovalDto {
  @ApiProperty({
    description:
      'Whether a period lock change needs a second person. Turning it off raises a request.',
  })
  @IsBoolean()
  required!: boolean;

  @ApiPropertyOptional({
    description: 'Why, when asking to turn approval off.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class RejectLockRequestDto {
  @ApiProperty({ description: 'Why the request is refused.' })
  @IsString()
  @MinLength(MIN_REASON_LENGTH)
  @MaxLength(500)
  note!: string;
}
