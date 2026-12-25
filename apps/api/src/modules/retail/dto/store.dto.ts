import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ListQueryDto } from '../../../core/common/query/list-query.dto';
import {
  STORE_ORDER_STATUSES,
  type StoreOrderStatus,
} from '../domain/store-status';
import { STORE_PROVIDERS, type StoreProvider } from '../domain/store-order';

export class CreateStoreDto {
  @ApiProperty({ enum: STORE_PROVIDERS })
  @IsIn(STORE_PROVIDERS)
  provider!: StoreProvider;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;

  @ApiProperty({ description: 'The secret the shop signs deliveries with.' })
  @IsString()
  @MinLength(16)
  @MaxLength(255)
  secret!: string;

  @ApiProperty({ description: 'Where the money the shop took lands.' })
  @IsUUID()
  modeId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @ApiPropertyOptional({
    description: 'Service item that shipping is billed as.',
  })
  @IsOptional()
  @IsUUID()
  shippingItemId?: string;
}

/** Everything but the shop it is; a secret is given only to replace it. */
export class UpdateStoreDto extends PartialType(
  OmitType(CreateStoreDto, ['provider'] as const),
) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class StoreOrderListDto extends ListQueryDto {
  @ApiPropertyOptional({ enum: STORE_ORDER_STATUSES })
  @IsOptional()
  @IsIn(STORE_ORDER_STATUSES)
  status?: StoreOrderStatus;
}
