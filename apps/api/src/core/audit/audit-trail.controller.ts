import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { AuditLogService } from '../common/audit-log.service';
import { CurrentTenant } from '../common/decorators/current-tenant.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import type { TenantContext } from '../tenants/tenant-context';
import { AuditExportService } from './audit-export.service';
import { AuditFilterDto, AuditTrailQueryDto } from './audit-trail.dto';

/** The tenant's audit trail: every write, who did it, to what, with the outcome. Owners and admins only. */
@ApiTags('audit-trail')
@ApiBearerAuth()
@ApiSecurity('tenant')
@UseGuards(RolesGuard)
@Roles('owner', 'admin')
@Controller('audit-trail')
export class AuditTrailController {
  constructor(
    private readonly audit: AuditLogService,
    private readonly exports: AuditExportService,
  ) {}

  @Get()
  @ApiOkResponse({
    description: 'The trail, newest first, with filters, a total and paging.',
  })
  list(@CurrentTenant() t: TenantContext, @Query() q: AuditTrailQueryDto) {
    return this.audit.page(t.tenantId, q);
  }

  @Get('verify')
  @ApiOkResponse({
    description:
      'Re-checks the hash chain; says where it first breaks, if it does.',
  })
  verify(@CurrentTenant() t: TenantContext) {
    return this.audit.verify(t.tenantId);
  }

  @Post('export')
  @HttpCode(202)
  @ApiOkResponse({
    description:
      'Enqueues a CSV export of the filtered trail; returns a job id.',
  })
  export(@CurrentTenant() t: TenantContext, @Body() filter: AuditFilterDto) {
    return this.exports.enqueue(t, filter);
  }

  @Get('export/:jobId')
  @ApiOkResponse({ description: 'State and result of an export job.' })
  status(@CurrentTenant() t: TenantContext, @Param('jobId') jobId: string) {
    return this.exports.status(t, jobId);
  }

  @Get('export/:jobId/download')
  @ApiOkResponse({ description: 'Downloads the file of a finished export.' })
  async download(
    @CurrentTenant() t: TenantContext,
    @Param('jobId') jobId: string,
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.exports.download(t, jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(buffer);
  }
}
