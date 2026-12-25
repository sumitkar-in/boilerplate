import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  HR_ADDRESS_KINDS,
  HR_GENDERS,
  HR_MARITAL_STATUSES,
  HR_RELATIONSHIPS,
  type HrAddressKind,
  type HrGender,
  type HrMaritalStatus,
  type HrRelationship,
} from '@boilerplate/contracts';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class PersonalDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  dateOfBirth?: string | null;
  @ApiPropertyOptional({ enum: HR_GENDERS })
  @IsOptional()
  @IsIn(HR_GENDERS)
  gender?: HrGender | null;
  @ApiPropertyOptional({ enum: HR_MARITAL_STATUSES })
  @IsOptional()
  @IsIn(HR_MARITAL_STATUSES)
  maritalStatus?: HrMaritalStatus | null;
  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  personalEmail?: string | null;
}

export class AddressDto {
  @ApiProperty({ enum: HR_ADDRESS_KINDS })
  @IsIn(HR_ADDRESS_KINDS)
  kind!: HrAddressKind;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) line1!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) line2?:
    string | null;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(128) city!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(128) state?:
    string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(16) postalCode?:
    string | null;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(64) country!: string;
}

export class RelationDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name!: string;
  @ApiProperty({ enum: HR_RELATIONSHIPS })
  @IsIn(HR_RELATIONSHIPS)
  relationship!: HrRelationship;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) phone?:
    string | null;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  dateOfBirth?: string | null;
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isEmergencyContact?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isDependent?: boolean;
}
