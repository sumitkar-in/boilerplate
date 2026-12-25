import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ACCOUNT_NATURES, type AccountNature } from '@boilerplate/contracts';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateGroupDto {
  @ApiProperty({ example: 'Current Assets' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiProperty({ enum: ACCOUNT_NATURES })
  @IsIn([...ACCOUNT_NATURES])
  nature!: AccountNature;

  @ApiPropertyOptional({
    description: 'Parent group; must have the same nature.',
  })
  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @ApiPropertyOptional({ description: 'Statutory schedule line.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  schedule?: string;
}
