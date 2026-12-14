import { Body, Get, Param, Post, Res } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  ExportInventoryCsvDto,
  ImportInventoryCsvDto,
} from './dto/inventory-csv.dto';
import { InventoryCsvService } from './inventory-csv.service';

@SharedAccess(
  'Each resource permission is checked inside the service when a job is enqueued or downloaded; a job is visible only inside its own tenant.',
)
@TenantModuleController('inventory', 'inventory/csv')
export class InventoryCsvController {
  constructor(private readonly csv: InventoryCsvService) {}

  @Post('export')
  @ApiCreatedResponse({
    description: 'Enqueues an inventory CSV export; returns a job id.',
  })
  exportCsv(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: ExportInventoryCsvDto,
  ) {
    return this.csv.enqueueExport(tenant, dto.resource, dto.query);
  }

  @Post('import')
  @ApiCreatedResponse({
    description:
      'Enqueues an inventory CSV import (categories, items, opening-stock); returns a job id.',
  })
  importCsv(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: ImportInventoryCsvDto,
  ) {
    return this.csv.enqueueImport(tenant, dto.resource, dto.csv);
  }

  @Get('jobs/:jobId')
  @ApiOkResponse({ description: 'State, progress and result of a CSV job.' })
  job(@CurrentTenant() tenant: TenantContext, @Param('jobId') jobId: string) {
    return this.csv.status(tenant, jobId);
  }

  @Get('jobs/:jobId/download')
  @ApiOkResponse({
    description: 'Downloads the file of a completed export job.',
  })
  async download(
    @CurrentTenant() tenant: TenantContext,
    @Param('jobId') jobId: string,
    @Res() res: Response,
  ) {
    const { filename, buffer } = await this.csv.download(tenant, jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }
}
