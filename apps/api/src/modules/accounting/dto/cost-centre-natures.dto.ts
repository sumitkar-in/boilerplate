import { ApiPropertyOptional } from '@nestjs/swagger';
import { ACCOUNT_NATURES, type AccountNature } from '@boilerplate/contracts';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
} from 'class-validator';

export class CostCentreNaturesDto {
  @ApiPropertyOptional({
    enum: ACCOUNT_NATURES,
    isArray: true,
    nullable: true,
    description: 'Omit or send null to go back to the default.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsIn([...ACCOUNT_NATURES], { each: true })
  natures?: AccountNature[] | null;
}
