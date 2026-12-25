import { PAYROLL_PERQUISITE_KINDS } from '@boilerplate/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

export class PerquisiteDto {
  @ApiProperty() @IsUUID() employeeId!: string;
  @ApiProperty({ example: '2026-04' })
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month!: string;
  @ApiProperty({ enum: PAYROLL_PERQUISITE_KINDS })
  @IsIn(PAYROLL_PERQUISITE_KINDS)
  kind!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;
  @ApiProperty() @Matches(/^[1-9]\d{0,14}$/) valueMinor!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{1,15}$/)
  recoveredMinor?: string;
  @ApiProperty() @Matches(/^[A-Z]{3}$/) currency!: string;
}
