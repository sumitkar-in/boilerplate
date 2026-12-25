import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, Matches } from 'class-validator';
import { COMPANY_PARAM } from '../domain/companies';

export class CompanyTanDto {
  @ApiProperty() @Matches(/^[A-Z]{4}[0-9]{5}[A-Z]$/) tan!: string;
}

export class CompanyQueryDto {
  @ApiPropertyOptional({ description: 'A company id, or `main`' })
  @IsOptional()
  @Matches(COMPANY_PARAM)
  company?: string;
  /** Read by the route itself; listed so the whitelist lets it through. */
  @ApiPropertyOptional()
  @IsOptional()
  year?: string;
}
