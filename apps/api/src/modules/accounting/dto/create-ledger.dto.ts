import { ApiProperty } from '@nestjs/swagger';
import { ACCOUNT_NATURES, type AccountNature } from '@boilerplate/contracts';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateLedgerDto {
  @ApiProperty({ example: 'HDFC Current Account' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiProperty({
    example: 'BANK-001',
    description: 'Unique within the tenant, case-insensitive.',
  })
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/)
  code!: string;

  @ApiProperty({
    enum: ACCOUNT_NATURES,
    description: 'Must equal the nature of the group.',
  })
  @IsIn([...ACCOUNT_NATURES])
  nature!: AccountNature;

  @ApiProperty()
  @IsUUID()
  groupId!: string;

  @ApiProperty({
    required: false,
    description:
      'Contra ledger (e.g. accumulated depreciation): normal balance opposes its nature.',
  })
  @IsOptional()
  @IsBoolean()
  isContra?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  gstApplicable?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  tdsApplicable?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  requiresCostCentre?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  requiresBranch?: boolean;

  @ApiProperty({ required: false, nullable: true })
  @IsOptional()
  @IsUUID()
  defaultCostCentreId?: string | null;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}
