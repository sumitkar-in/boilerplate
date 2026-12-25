import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { IsMoneyMinor } from '../../../core/money';

export class OpenRegisterDto {
  @ApiPropertyOptional({ description: 'Required once terminals are set up.' })
  @IsOptional()
  @IsUUID()
  terminalId?: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  till!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiProperty({ description: 'The cash payment mode of this drawer.' })
  @IsUUID()
  modeId!: string;

  @ApiProperty()
  @IsMoneyMinor()
  openingMinor!: string;
}

export class RegisterMovementDto {
  @ApiProperty({ enum: ['in', 'out'] })
  @IsIn(['in', 'out'])
  direction!: 'in' | 'out';

  @ApiProperty()
  @IsMoneyMinor()
  amountMinor!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  reason!: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(90)
  idempotencyKey!: string;
}

export class CloseRegisterDto {
  @ApiProperty()
  @IsMoneyMinor()
  countedMinor!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class TerminalDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class TerminalActiveDto {
  @ApiProperty()
  @IsBoolean()
  isActive!: boolean;
}
