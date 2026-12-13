import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  BOOKS_TYPES,
  COMPANY_TYPES,
  type BooksType,
  type CompanyType,
} from '@boilerplate/contracts';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

const text = (max: number) => [IsOptional(), IsString(), MaxLength(max)];
const apply =
  (...decorators: PropertyDecorator[]): PropertyDecorator =>
  (target, key) =>
    decorators.forEach((d) => d(target, key));
const nullable = (v: unknown) => v !== null && v !== undefined;
const date = () =>
  apply(
    ValidateIf((_, v) => nullable(v)),
    IsISO8601({ strict: true }),
    Matches(/^\d{4}-\d{2}-\d{2}$/),
  );

/** The whole profile is replaced on every save, so a field left out is cleared. The name and logo are branding. */
export class UpdateCompanyProfileDto {
  @ApiPropertyOptional()
  @apply(...text(32))
  companyCode?: string | null;

  @ApiPropertyOptional({ enum: COMPANY_TYPES, nullable: true })
  @apply(ValidateIf((_, v) => nullable(v)), IsIn(COMPANY_TYPES))
  companyType?: CompanyType | null;

  @ApiPropertyOptional({ enum: BOOKS_TYPES })
  @apply(IsOptional(), IsIn(BOOKS_TYPES))
  booksType?: BooksType;

  @ApiPropertyOptional({ nullable: true })
  @date()
  formationDate?: string | null;

  @ApiPropertyOptional()
  @apply(IsOptional(), IsBoolean())
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Keep separate books for each branch.' })
  @apply(IsOptional(), IsBoolean())
  branchAccounting?: boolean;

  @ApiPropertyOptional()
  @apply(...text(2000))
  address?: string | null;

  @ApiPropertyOptional()
  @apply(...text(120))
  city?: string | null;

  @ApiPropertyOptional({ example: '29' })
  @apply(
    ValidateIf((_, v) => nullable(v) && v !== ''),
    Matches(/^\d{2}$/),
  )
  gstStateCode?: string | null;

  @ApiPropertyOptional()
  @apply(...text(6))
  pinCode?: string | null;

  @ApiPropertyOptional()
  @apply(...text(32))
  phone?: string | null;

  @ApiPropertyOptional()
  @apply(ValidateIf((_, v) => nullable(v)), IsEmail(), MaxLength(255))
  email?: string | null;

  @ApiPropertyOptional()
  @apply(...text(10))
  panNumber?: string | null;

  @ApiPropertyOptional()
  @apply(IsOptional(), IsBoolean())
  cinApplicable?: boolean;

  @ApiPropertyOptional()
  @apply(...text(21))
  cinNumber?: string | null;

  @ApiPropertyOptional()
  @apply(IsOptional(), IsBoolean())
  tdsApplicable?: boolean;

  @ApiPropertyOptional({ description: 'The TAN.' })
  @apply(...text(10))
  tdsNumber?: string | null;

  @ApiPropertyOptional()
  @apply(IsOptional(), IsBoolean())
  udyamRegistered?: boolean;

  @ApiPropertyOptional()
  @apply(...text(24))
  udyamNumber?: string | null;

  @ApiPropertyOptional()
  @apply(IsOptional(), IsBoolean())
  startupIndiaRegistered?: boolean;

  @ApiPropertyOptional()
  @apply(...text(32))
  startupIndiaNumber?: string | null;

  @ApiPropertyOptional()
  @apply(IsOptional(), IsBoolean())
  gstRegistered?: boolean;

  @ApiPropertyOptional()
  @apply(...text(15))
  gstNumber?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @date()
  gstRegistrationDate?: string | null;
}
