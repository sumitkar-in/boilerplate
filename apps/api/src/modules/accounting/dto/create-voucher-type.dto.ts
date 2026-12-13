import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { VOUCHER_KINDS, type VoucherKind } from '@boilerplate/contracts';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateVoucherTypeDto {
  @ApiProperty({
    example: 'JV',
    description: 'Short unique code, case-insensitive.',
  })
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{0,15}$/)
  code!: string;

  @ApiProperty({ example: 'Journal Voucher' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiProperty({ enum: VOUCHER_KINDS })
  @IsIn([...VOUCHER_KINDS])
  kind!: VoucherKind;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
