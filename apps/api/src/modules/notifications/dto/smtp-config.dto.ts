import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsFQDN,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { isIP } from 'node:net';
import { ALLOWED_SMTP_PORTS } from '../adapters/smtp-host-guard';

const MAX_FIELD = 255;
const MAX_PASSWORD = 512;

export class UpdateSmtpConfigDto {
  @ApiProperty({ example: 'smtp.example.com' })
  @ValidateIf((o: UpdateSmtpConfigDto) => !isIP(o.host))
  @IsFQDN({ require_tld: true })
  @MaxLength(MAX_FIELD)
  host!: string;

  @ApiProperty({ example: 587, enum: ALLOWED_SMTP_PORTS })
  @IsInt()
  @IsIn(ALLOWED_SMTP_PORTS)
  port!: number;

  @ApiProperty({
    description:
      'Implicit TLS (usually port 465). Otherwise STARTTLS is required.',
  })
  @IsBoolean()
  secure!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(MAX_FIELD)
  username?: string;

  @ApiPropertyOptional({
    description:
      'Write-only. Leave out to keep the saved password; send an empty string to remove it.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_PASSWORD)
  password?: string;

  @ApiProperty()
  @IsEmail()
  fromEmail!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(MAX_FIELD)
  fromName?: string;

  @ApiProperty({
    description:
      'When false, the tenant sends through the platform mail instead.',
  })
  @IsBoolean()
  enabled!: boolean;
}

export class TestSmtpDto {
  @ApiProperty({ description: 'Where to send the test message.' })
  @IsEmail()
  to!: string;
}
