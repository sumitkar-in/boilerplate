import { BadRequestException, Body, Get, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingCsvService } from './accounting-csv.service';
import { Gstr2bImportDto, Gstr2bQueryDto } from './dto/gstr2b.dto';
import { Gstr2bService } from './gstr2b.service';

@TenantModuleController('accounting', 'accounting/gstr-2b')
export class Gstr2bController {
  constructor(
    private readonly service: Gstr2bService,
    private readonly jobs: AccountingCsvService,
  ) {}

  @Get()
  @Permissions('accounting:tax-lines:read')
  @ApiOkResponse({
    description: 'The imported month matched against purchases in the books.',
  })
  reconcile(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: Gstr2bQueryDto,
  ) {
    return this.service.reconcile(tenant, q);
  }

  @Post('import')
  @Permissions('accounting:tax-settings:update')
  @ApiCreatedResponse({
    description:
      'Enqueues an import of one month from CSV or XLSX in our own columns; returns a job id.',
  })
  async import(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: Gstr2bImportDto,
  ) {
    if (!dto.csv === !dto.xlsx)
      throw new BadRequestException('Give the file as csv or as xlsx');
    return this.jobs.enqueueGstr2b(tenant, {
      period: dto.period,
      gstin: await this.service.gstin(tenant, dto.gstin),
      csv: dto.csv,
      xlsx: dto.xlsx,
    });
  }
}
