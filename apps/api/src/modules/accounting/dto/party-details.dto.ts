import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PARTY_REGISTRATION_TYPES } from '@boilerplate/contracts';

/** Registration and contact details. Fields left out are unchanged; null clears one. All but the type are PII. */
export class PartyDetailsDto {
  @ApiPropertyOptional({ enum: PARTY_REGISTRATION_TYPES, nullable: true })
  @IsOptional()
  @IsIn([...PARTY_REGISTRATION_TYPES])
  registrationType?: (typeof PARTY_REGISTRATION_TYPES)[number] | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  contactPerson?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  address?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  postalCode?: string | null;
}
