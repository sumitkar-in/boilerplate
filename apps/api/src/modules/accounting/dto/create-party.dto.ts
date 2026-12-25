import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PARTY_KINDS, type PartyKind } from '@boilerplate/contracts';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreatePartyDto {
  @ApiProperty({
    example: 'C001',
    description: 'Unique, case-insensitive. Cannot be changed later.',
  })
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/, {
    message:
      'code must be 1 to 40 letters, digits, dots, dashes or underscores, starting with a letter or digit',
  })
  code!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiProperty({
    enum: PARTY_KINDS,
    description:
      'Decides which sub-ledgers are created. Cannot be changed later.',
  })
  @IsIn(PARTY_KINDS)
  kind!: PartyKind;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional({ description: 'Tax registration number (PII).' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  taxId?: string;

  @ApiPropertyOptional({
    enum: ['individual', 'business'],
    description: 'A GSTIN given on a new party means business.',
  })
  @IsOptional()
  @IsIn(['individual', 'business'])
  profileType?: 'individual' | 'business';
}
