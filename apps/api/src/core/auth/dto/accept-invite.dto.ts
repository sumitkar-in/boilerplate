import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MinLength, MaxLength } from 'class-validator';

/** Checked where a password is being set; an existing one is only verified. */
export const NEW_PASSWORD_PATTERN =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;
export const NEW_PASSWORD_RULE =
  'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character.';

export class AcceptInviteDto {
  @ApiProperty({ example: 'invite-token' })
  @IsString()
  token!: string;

  @ApiProperty({
    example: 'correct-horse-battery-staple',
    description:
      'A new password, or the current one when the email already has an account.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional({ example: 'Ada Lovelace' })
  @IsOptional()
  @IsString()
  fullName?: string;
}
