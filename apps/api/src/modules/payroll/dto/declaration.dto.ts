import { PAYROLL_TDS_REGIMES } from '@boilerplate/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const AMOUNT = /^\d{1,15}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_ROWS = 50;

export class DeclaredItemDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(32) code!: string;
  @ApiProperty() @Matches(AMOUNT) amountMinor!: string;
}

export class RentPeriodDto {
  @ApiPropertyOptional({
    description: 'A period held already: keeps its landlord number',
  })
  @IsOptional()
  @IsUUID()
  id?: string;
  @ApiProperty() @Matches(MONTH) fromMonth!: string;
  @ApiProperty() @Matches(MONTH) toMonth!: string;
  @ApiProperty() @Matches(AMOUNT) monthlyRentMinor!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(64) city!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Z]{5}[0-9]{4}[A-Z]$/)
  landlordPan?: string;
}

export class SaveDeclarationDto {
  @ApiProperty({ description: 'The year the tax year starts in' })
  @IsInt()
  @Min(2000)
  @Max(2200)
  year!: number;

  @ApiPropertyOptional({ enum: PAYROLL_TDS_REGIMES })
  @IsOptional()
  @IsIn(PAYROLL_TDS_REGIMES)
  regime?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(AMOUNT)
  previousIncomeMinor?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(AMOUNT)
  previousTdsMinor?: string;

  @ApiProperty({ type: [DeclaredItemDto] })
  @IsArray()
  @ArrayMaxSize(MAX_ROWS)
  @ValidateNested({ each: true })
  @Type(() => DeclaredItemDto)
  items!: DeclaredItemDto[];

  @ApiProperty({ type: [RentPeriodDto] })
  @IsArray()
  @ArrayMaxSize(MAX_ROWS)
  @ValidateNested({ each: true })
  @Type(() => RentPeriodDto)
  rent!: RentPeriodDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  submit?: boolean;
}

export class ApprovedItemDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(32) code!: string;
  @ApiProperty() @Matches(AMOUNT) approvedMinor!: string;
}

export class ApprovedRentDto {
  @ApiProperty() @IsUUID() id!: string;
  @ApiProperty() @Matches(AMOUNT) approvedMinor!: string;
}

export class VerifyDeclarationDto {
  @ApiProperty({ type: [ApprovedItemDto] })
  @IsArray()
  @ArrayMaxSize(MAX_ROWS)
  @ValidateNested({ each: true })
  @Type(() => ApprovedItemDto)
  items!: ApprovedItemDto[];

  @ApiProperty({ type: [ApprovedRentDto] })
  @IsArray()
  @ArrayMaxSize(MAX_ROWS)
  @ValidateNested({ each: true })
  @Type(() => ApprovedRentDto)
  rent!: ApprovedRentDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(AMOUNT)
  previousIncomeMinor?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(AMOUNT)
  previousTdsMinor?: string;
}

export class ProofDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2200)
  year!: number;

  @ApiProperty({
    description: 'A deduction code, a rent period id, or "previous"',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  claim!: string;
}
