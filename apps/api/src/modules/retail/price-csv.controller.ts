import { Body, Get, HttpCode, Param, Post } from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { PRICE_CSV_LIMITS } from './jobs/price-csv.types';
import { PriceCsvService } from './price-csv.service';

class ImportPricesDto {
  @IsString()
  @MinLength(1)
  @MaxLength(PRICE_CSV_LIMITS.maxCsvChars)
  csv!: string;
}

@TenantModuleController('retail', 'retail/price-csv')
export class PriceCsvController {
  constructor(private readonly csv: PriceCsvService) {}

  @Post('export')
  @HttpCode(202)
  @Permissions('retail:settings:read')
  export(@CurrentTenant() t: TenantContext) {
    return this.csv.start(t);
  }

  @Post('import')
  @HttpCode(202)
  @Permissions('retail:settings:create')
  import(@CurrentTenant() t: TenantContext, @Body() dto: ImportPricesDto) {
    return this.csv.start(t, dto.csv);
  }

  @Get(':jobId')
  @Permissions('retail:settings:read')
  status(@CurrentTenant() t: TenantContext, @Param('jobId') jobId: string) {
    return this.csv.status(t, jobId);
  }
}
