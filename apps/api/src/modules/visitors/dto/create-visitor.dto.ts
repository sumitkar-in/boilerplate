import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDate,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

// Status, entry/exit times and the badge number are set by the server only.
export class CreateVisitorDto {
  @ApiProperty({ example: 'Ada Lovelace' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiProperty({ example: '+15551234567' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  phone!: string;

  @ApiPropertyOptional({ example: 'person@example.com' })
  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  email?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  company?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  purpose?: string | null;

  @ApiPropertyOptional({ description: 'Employee being visited' })
  @IsOptional()
  @IsUUID()
  hostEmployeeId?: string | null;

  @ApiPropertyOptional({ description: 'Host, when not an employee record' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  hostName?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  vehicleNumber?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;

  @ApiPropertyOptional({
    description: 'Set to pre-register; omit to check a walk-in visitor in now',
  })
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  expectedAt?: Date | null;
}
