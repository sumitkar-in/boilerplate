import { PartialType, PickType } from '@nestjs/swagger';
import { CreateAssetDto } from './create-asset.dto';

/** Only a draft can be edited; its category and cost are fixed once it is capitalised. */
export class UpdateAssetDto extends PartialType(
  PickType(CreateAssetDto, [
    'name',
    'branchId',
    'purchaseDate',
    'costMinor',
    'salvageMinor',
    'categoryId',
  ] as const),
) {}
