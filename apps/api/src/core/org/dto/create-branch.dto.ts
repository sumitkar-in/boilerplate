import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BRANCH_TYPES, type BranchType } from '@boilerplate/contracts';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateBranchDto {
  @ApiProperty({
    example: 'BLR-01',
    description: 'Short unique code (case-insensitive). Fixed after creation.',
  })
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/, {
    message: 'code must be letters, digits, dash or underscore (max 32)',
  })
  code!: string;

  @ApiProperty({ example: 'Bengaluru branch' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  address?: string;

  @ApiPropertyOptional({ enum: BRANCH_TYPES })
  @IsOptional()
  @IsIn(BRANCH_TYPES)
  branchType?: BranchType;

  @ApiPropertyOptional({ nullable: false })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;

  @ApiPropertyOptional({ nullable: false })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  state?: string;

  @ApiPropertyOptional({ nullable: false })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  pinCode?: string;

  @ApiPropertyOptional({ nullable: false })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional({ nullable: false })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  managerName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({
    description:
      'Reference to the branch tax registration. Meaning is decided by the tax task (T-178).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  taxRegistrationRef?: string;

  @ApiPropertyOptional({
    description: 'State or other sub-jurisdiction of the tax registration.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  jurisdictionCode?: string;

  @ApiPropertyOptional({
    description: 'Company of the branch; none is the main one.',
  })
  @IsOptional()
  @IsUUID()
  entityId?: string;
}
