import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import {
  COST_CENTRE_CODE_MAX,
  COST_CENTRE_NAME_MAX,
} from '../domain/cost-centre';

export class CreateCostCentreDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(COST_CENTRE_CODE_MAX)
  @Matches(/^\S+(?: \S+)*$/)
  code!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(COST_CENTRE_NAME_MAX)
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsUUID()
  parentId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
