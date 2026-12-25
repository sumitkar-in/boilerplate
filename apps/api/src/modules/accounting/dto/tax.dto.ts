import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
  IsDateString,
  ValidateIf,
} from 'class-validator';
import { CURRENCY_EXPONENTS } from '@boilerplate/contracts';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MINOR = /^[1-9]\d{0,17}$/;
export const TAX_KINDS = ['goods', 'service'] as const;
export const RATE_CLASSES = [
  'standard',
  'reduced',
  'zero',
  'exempt',
  'out-of-scope',
  'special',
] as const;
export const SCOPES = ['always', 'within', 'between'] as const;
export const SCHEMES = ['regular', 'simplified', 'group'] as const;
export const ROUNDING_MODES = [
  'HALF_UP',
  'HALF_EVEN',
  'HALF_DOWN',
  'UP',
  'DOWN',
  'CEILING',
  'FLOOR',
] as const;
export const CREDIT_TREATMENTS = ['recoverable', 'blocked'] as const;
export const LEDGER_TREATMENTS = ['payable', 'recoverable', 'blocked'] as const;

export class CreateTaxCodeDto {
  @ApiProperty({ example: 'TAX-18', description: 'Fixed after creation.' })
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/)
  code!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiProperty({ enum: TAX_KINDS })
  @IsIn(TAX_KINDS)
  kind!: (typeof TAX_KINDS)[number];

  @ApiProperty({ enum: RATE_CLASSES })
  @IsIn(RATE_CLASSES)
  rateClass!: (typeof RATE_CLASSES)[number];
}

/** Code, kind and rate class are fixed: posted tax lines refer to them. Rates change through new rate rows. */
export class UpdateTaxCodeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateTaxRateDto {
  @ApiProperty()
  @IsUUID()
  taxCodeId!: string;

  @ApiProperty({ example: 'part-a' })
  @IsString()
  @Matches(/^[a-z][a-z0-9-]{0,23}$/)
  component!: string;

  @ApiProperty({
    example: 'Central',
    description: 'Display name for the component.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  label!: string;

  @ApiProperty({ enum: SCOPES })
  @IsIn(SCOPES)
  scope!: (typeof SCOPES)[number];

  @ApiProperty({ example: 900, description: 'Basis points: 900 = 9%.' })
  @IsInt()
  @Min(0)
  @Max(100000)
  rateBp!: number;

  @ApiProperty({
    example: '2026-04-01',
    description:
      'Applies from this date until a later row for the same code and component.',
  })
  @IsISO8601({ strict: true })
  @Matches(DATE)
  effectiveFrom!: string;

  @ApiPropertyOptional({
    description: 'Where the rate comes from, e.g. a notification reference.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  source?: string;

  @ApiPropertyOptional({
    description: 'True only when a qualified adviser has verified the rate.',
  })
  @IsOptional()
  @IsBoolean()
  verified?: boolean;
}

export class RetireTaxRateDto {
  @ApiProperty()
  @IsUUID()
  taxCodeId!: string;

  @ApiProperty({ example: 'cgst' })
  @IsString()
  @MaxLength(24)
  component!: string;

  @ApiProperty({
    example: '2026-10-01',
    description:
      'The component has no rate from this date; older documents keep theirs.',
  })
  @IsISO8601({ strict: true })
  @Matches(DATE)
  effectiveFrom!: string;

  @ApiPropertyOptional({ description: 'Why: e.g. a notification reference.' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  source?: string;
}

export class TaxSettingsDto {
  @ApiPropertyOptional({
    nullable: true,
    example: 'IN',
    description:
      "ISO country code. When set, jurisdiction codes must come from that country's list (GET accounting/tax/jurisdictions).",
  })
  @IsOptional()
  @Matches(/^[A-Z]{2}$/)
  country?: string;

  @ApiPropertyOptional({
    nullable: true,
    description:
      "The company's sub-jurisdiction code, compared with each party's.",
  })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_/-]{0,31}$/)
  jurisdictionCode?: string;

  @ApiPropertyOptional({ enum: SCHEMES })
  @IsOptional()
  @IsIn(SCHEMES)
  scheme?: (typeof SCHEMES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  priceInclusiveDefault?: boolean;

  @ApiPropertyOptional({
    enum: ROUNDING_MODES,
    description:
      'How tax is rounded, once per line. Not given means the preset mode applies.',
  })
  @IsOptional()
  @IsIn(ROUNDING_MODES)
  roundingMode?: (typeof ROUNDING_MODES)[number];

  @ApiPropertyOptional({
    description:
      'Letter of undertaking for zero-rated supplies without tax; needs both dates.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  lutNumber?: string;

  @ApiPropertyOptional({ example: '2026-04-01' })
  @IsOptional()
  @IsDateString()
  lutValidFrom?: string;

  @ApiPropertyOptional({ example: '2027-03-31' })
  @IsOptional()
  @IsDateString()
  lutValidTo?: string;
}

export class TaxCreditRuleDto {
  @ApiProperty({ enum: RATE_CLASSES })
  @IsIn(RATE_CLASSES)
  rateClass!: (typeof RATE_CLASSES)[number];

  @ApiProperty({
    enum: CREDIT_TREATMENTS,
    description:
      'recoverable: input tax is claimed. blocked: it is a cost, posted to the blocked ledger.',
  })
  @IsIn(CREDIT_TREATMENTS)
  treatment!: (typeof CREDIT_TREATMENTS)[number];
}

export class TaxCreditRulesDto {
  @ApiProperty({ type: [TaxCreditRuleDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => TaxCreditRuleDto)
  rules!: TaxCreditRuleDto[];
}

export class TaxLedgerMapEntryDto {
  @ApiProperty({
    enum: ['output', 'input', 'reverse'],
    description: "'reverse' maps the liability of a reverse-charge purchase.",
  })
  @IsIn(['output', 'input', 'reverse'])
  direction!: 'output' | 'input' | 'reverse';

  @ApiProperty({ example: 'part-a' })
  @IsString()
  @Matches(/^[a-z][a-z0-9-]{0,23}$/)
  component!: string;

  @ApiProperty({
    enum: LEDGER_TREATMENTS,
    description: 'Output tax is payable; input tax is recoverable or blocked.',
  })
  @IsIn(LEDGER_TREATMENTS)
  treatment!: (typeof LEDGER_TREATMENTS)[number];

  @ApiProperty()
  @IsUUID()
  ledgerId!: string;
}

export class TaxLedgerMapDto {
  @ApiProperty({ type: [TaxLedgerMapEntryDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => TaxLedgerMapEntryDto)
  entries!: TaxLedgerMapEntryDto[];
}

export class PartyTaxProfileDto {
  @ApiPropertyOptional({ description: 'Not needed for a party outside India.' })
  @ValidateIf(
    (o: PartyTaxProfileDto) =>
      o.supplyType !== 'overseas' || o.jurisdictionCode !== undefined,
  )
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_/-]{0,31}$/)
  jurisdictionCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isConsumer?: boolean;

  @ApiPropertyOptional({ enum: ['regular', 'sez', 'overseas'] })
  @IsOptional()
  @IsIn(['regular', 'sez', 'overseas'])
  supplyType?: 'regular' | 'sez' | 'overseas';
}

export class TaxPreviewLineDto {
  @ApiProperty({ example: '100000', description: 'Positive minor units.' })
  @IsString()
  @Matches(MINOR)
  amountMinor!: string;
}

export class TaxPreviewDto {
  @ApiProperty()
  @IsUUID()
  taxCodeId!: string;

  @ApiProperty({ example: '2026-06-01' })
  @IsISO8601({ strict: true })
  @Matches(DATE)
  date!: string;

  @ApiPropertyOptional({
    description:
      "The party being billed; its tax profile gives the customer's jurisdiction.",
  })
  @IsOptional()
  @IsUUID()
  partyId?: string;

  @ApiPropertyOptional({ description: 'Used when no party is given.' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_/-]{0,31}$/)
  customerJurisdiction?: string;

  @ApiPropertyOptional({ description: 'Defaults to the base currency.' })
  @IsOptional()
  @IsIn(Object.keys(CURRENCY_EXPONENTS))
  currency?: string;

  @ApiPropertyOptional({ description: 'Defaults to the tax settings.' })
  @IsOptional()
  @IsBoolean()
  priceInclusive?: boolean;

  @ApiProperty({ type: [TaxPreviewLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @Type(() => TaxPreviewLineDto)
  lines!: TaxPreviewLineDto[];

  @ApiPropertyOptional({ description: 'The branch making the supply.' })
  @IsOptional()
  @IsUUID()
  branchId?: string;
}
