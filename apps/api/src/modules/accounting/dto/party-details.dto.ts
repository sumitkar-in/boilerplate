import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  MSME_CLASSES,
  PARTY_REGISTRATION_TYPES,
  type MsmeClass,
} from '@boilerplate/contracts';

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

  @ApiPropertyOptional({
    enum: MSME_CLASSES,
    nullable: true,
    description: 'What a supplier is registered as under the MSME law.',
  })
  @IsOptional()
  @IsIn([...MSME_CLASSES])
  msmeClass?: MsmeClass | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Days to pay agreed with the supplier in writing.',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  agreedCreditDays?: number | null;
}
