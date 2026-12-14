import { Body, Get, Param, Post, Res } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CrmCsvService } from './crm-csv.service';
import { ExportCrmCsvDto, ImportCrmCsvDto } from './dto/crm-csv.dto';

// Declared before the resource controllers' ':id' routes can match: the path is crm/csv, not crm/<resource>/:id.
// Permission is enforced per resource inside CrmCsvService (crm:<resource>:read|create).
@SharedAccess(
  'Each resource permission is checked inside the service when a job is enqueued or downloaded; a job is visible only inside its own tenant.',
)
@TenantModuleController('crm', 'crm/csv')
export class CrmCsvController {
  constructor(private readonly csv: CrmCsvService) {}

  @Post('export')
  @ApiCreatedResponse({
    description: 'Enqueues a CSV export; returns a job id.',
  })
  exportCsv(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: ExportCrmCsvDto,
  ) {
    return this.csv.enqueueExport(tenant, dto.resource, dto.query);
  }

  @Post('import')
  @ApiCreatedResponse({
    description: 'Enqueues a CSV import; returns a job id.',
  })
  importCsv(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: ImportCrmCsvDto,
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
    const { buffer, fileName } = await this.csv.download(tenant, jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(buffer);
  }
}
