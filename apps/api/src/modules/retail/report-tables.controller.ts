import {
  Body,
  Delete,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { PdfService, safeFileName, sendPdf } from '../../core/pdf';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  ReportExportDto,
  ReportQueryDto,
  SaveReportDto,
  OverviewQueryDto,
} from './dto/report.dto';
import { DashboardService } from './dashboard.service';
import { reportCsv, reportPdf, reportXlsx } from './prints/report.print';
import { ReportTablesService } from './report-tables.service';
import { SavedReportsService } from './saved-reports.service';

const TYPES = {
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
} as const;

@TenantModuleController('retail', 'retail/reports')
export class ReportTablesController {
  constructor(
    private readonly tables: ReportTablesService,
    private readonly pdf: PdfService,
    private readonly saved: SavedReportsService,
    private readonly dashboard: DashboardService,
  ) {}

  @Get('dashboard')
  @Permissions('retail:reports:read')
  overview(@CurrentTenant() t: TenantContext, @Query() q: OverviewQueryDto) {
    return this.dashboard.overview(t, q.date);
  }

  @Get('saved')
  @Permissions('retail:reports:read')
  list(@CurrentTenant() t: TenantContext) {
    return this.saved.list(t);
  }

  @Post('saved')
  @Permissions('retail:reports:create')
  save(@CurrentTenant() t: TenantContext, @Body() dto: SaveReportDto) {
    return this.saved.save(t, dto);
  }

  @Delete('saved/:id')
  @Permissions('retail:reports:create')
  remove(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.saved.remove(t, id);
  }

  /** The branches a report can be narrowed to. */
  @Get('branches')
  @Permissions('retail:reports:read')
  async branches(@CurrentTenant() t: TenantContext) {
    return this.tables.myBranches(t);
  }

  @Get('table')
  @Permissions('retail:reports:read')
  table(@CurrentTenant() t: TenantContext, @Query() q: ReportQueryDto) {
    return this.tables.table(t, q);
  }

  @Get('table/export')
  @Permissions('retail:reports:read')
  async export(
    @CurrentTenant() t: TenantContext,
    @Query() q: ReportExportDto,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const table = await this.tables.table(t, q);
    const name = `${q.kind}-by-${this.tables.groupsOf(q).join('-')}`;
    if (q.format === 'pdf') {
      const doc = reportPdf(
        table,
        name,
        `${q.from} to ${q.to}`,
        this.pdf.localeFor(lang),
      );
      sendPdf(res, await this.pdf.render(t, doc), safeFileName(name, 'report'));
      return;
    }
    res.setHeader('content-type', TYPES[q.format]);
    res.setHeader(
      'content-disposition',
      `attachment; filename="${safeFileName(name, 'report')}.${q.format}"`,
    );
    res.send(q.format === 'csv' ? reportCsv(table) : reportXlsx(table));
  }
}
