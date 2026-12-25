import { ApiPropertyOptional } from '@nestjs/swagger';
import { BRANCH_TYPES, type BranchType } from '@boilerplate/contracts';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  ValidateIf,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

/** The code is fixed at creation: other modules refer to a branch by id and show its code in documents. */
export class UpdateBranchDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  address?: string | null;

  @ApiPropertyOptional({ enum: BRANCH_TYPES })
  @IsOptional()
  @IsIn(BRANCH_TYPES)
  branchType?: BranchType;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  state?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  pinCode?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  managerName?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsEmail()
  @MaxLength(255)
  email?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  taxRegistrationRef?: string | null;

  @ApiPropertyOptional({
    description:
      'Deactivate instead of deleting; inactive branches cannot be chosen on new documents.',
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    nullable: true,
    description: 'State or other sub-jurisdiction of the tax registration.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  jurisdictionCode?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Company of the branch; null is the main one.',
  })
  @IsOptional()
  @IsUUID()
  entityId?: string | null;
}
