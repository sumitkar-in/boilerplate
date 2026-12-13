import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  PARTY_CONTROL_KINDS,
  SYSTEM_LEDGER_ROLES,
  type PartyControlKind,
  type SystemLedgerRole,
} from '@boilerplate/contracts';

import { MAX_EDGES, MAX_EDGE_DAYS } from '../domain/ageing';

/** The column width of `ac_party_settings.code_template`. */
const CODE_TEMPLATE_MAX = 32;

export class SystemLedgerEntryDto {
  @ApiProperty({ enum: SYSTEM_LEDGER_ROLES })
  @IsIn([...SYSTEM_LEDGER_ROLES])
  role!: SystemLedgerRole;

  @ApiProperty()
  @IsUUID()
  ledgerId!: string;
}

export class SystemLedgersDto {
  @ApiProperty({ type: [SystemLedgerEntryDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(SYSTEM_LEDGER_ROLES.length)
  @ValidateNested({ each: true })
  @Type(() => SystemLedgerEntryDto)
  entries!: SystemLedgerEntryDto[];
}

export class PartyControlEntryDto {
  @ApiProperty({ enum: PARTY_CONTROL_KINDS })
  @IsIn([...PARTY_CONTROL_KINDS])
  kind!: PartyControlKind;

  @ApiProperty()
  @IsUUID()
  controlGroupId!: string;

  @ApiProperty({ example: 'R-{code}' })
  @IsString()
  @MaxLength(CODE_TEMPLATE_MAX)
  codeTemplate!: string;
}

export class PartyControlDto {
  @ApiProperty({ type: [PartyControlEntryDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(PARTY_CONTROL_KINDS.length)
  @ValidateNested({ each: true })
  @Type(() => PartyControlEntryDto)
  entries!: PartyControlEntryDto[];
}

export class AgeingEdgesDto {
  @ApiPropertyOptional({
    type: [Number],
    nullable: true,
    description:
      'Ascending whole days past due. Omit or send null to go back to the default.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_EDGES)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(MAX_EDGE_DAYS, { each: true })
  edges?: number[] | null;
}
