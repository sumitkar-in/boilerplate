import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { IsMoneyMinor } from '../../../core/money';

export class OpenRegisterDto {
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

  @ApiProperty({ description: 'The other side of the entry.' })
  @IsUUID()
  ledgerId!: string;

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
