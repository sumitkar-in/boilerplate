import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { CreateAssetDto } from './create-asset.dto';

/** Only a draft can edit financial/depreciation fields; custody & metadata notes can also be recorded. */
export class UpdateAssetDto extends PartialType(
  OmitType(CreateAssetDto, ['assetNo'] as const),
) {
  @ApiPropertyOptional({
    description:
      'Optional note recorded in custody history if custodian or zone changes.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  custodyNote?: string;
}
