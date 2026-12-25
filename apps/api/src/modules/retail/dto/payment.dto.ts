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
import {
  GATEWAY_PROVIDERS,
  type GatewayProvider,
} from '../../../core/adapters/payment/payment.port';
import { IsMoneyMinor } from '../../../core/money';

export class UpiIntentDto {
  @ApiProperty()
  @IsUUID()
  modeId!: string;

  @ApiProperty()
  @IsMoneyMinor()
  amountMinor!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class GatewayAccountDto {
  @ApiProperty({ enum: GATEWAY_PROVIDERS })
  @IsIn(GATEWAY_PROVIDERS)
  provider!: GatewayProvider;

  @ApiProperty()
  @IsBoolean()
  isLive!: boolean;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  keyId!: string;

  @ApiPropertyOptional({ description: 'Left out to keep the stored one.' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(256)
  secret?: string;

  @ApiPropertyOptional({ description: 'PayU merchant id.' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  merchantId?: string;

  @ApiProperty({ description: 'Where money taken through the provider lands.' })
  @IsUUID()
  modeId!: string;

  @ApiProperty()
  @IsBoolean()
  isActive!: boolean;
}

export class CreateLinkDto {
  @ApiProperty()
  @IsUUID()
  billId!: string;
}
