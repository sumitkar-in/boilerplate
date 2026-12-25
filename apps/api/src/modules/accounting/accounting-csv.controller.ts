import {
  BadRequestException,
  Body,
  Get,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingCsvService } from './accounting-csv.service';
import {
  ExportAccountingCsvDto,
  ImportAccountingCsvDto,
  ImportAccountingFileDto,
} from './dto/accounting-csv.dto';
import {
  ACCOUNTING_EXPORT_TYPES,
  type AccountingExportFormat,
} from './jobs/accounting-csv.types';

// The path is accounting/csv, so it cannot be taken for accounting/<resource>/:id.
// Permission is enforced per resource inside AccountingCsvService (accounting:<resource>:read|create).
@SharedAccess(
  'Each resource permission is checked inside the service when a job is enqueued or downloaded; a job is visible only inside its own tenant.',
)
@TenantModuleController('accounting', 'accounting/csv')
export class AccountingCsvController {
  constructor(private readonly csv: AccountingCsvService) {}

  @Post('export')
  @ApiCreatedResponse({
    description:
      'Enqueues an export of a list or report as CSV, Excel or PDF; returns a job id.',
  })
  exportCsv(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: ExportAccountingCsvDto,
  ) {
    return this.csv.enqueueExport(tenant, dto.resource, dto.query, dto.format);
  }

  @Post('import')
  @ApiCreatedResponse({
    description:
      'Enqueues a CSV import (parties: code, name, kind, email, phone, taxId; cost centres: code, name, parentCode, isActive); returns a job id. Rows whose code exists are left alone.',
  })
  importCsv(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: ImportAccountingCsvDto,
  ) {
    return this.csv.enqueueImport(tenant, dto.resource, { csv: dto.csv });
  }

  @Post('import-file')
  @ApiConsumes('multipart/form-data')
  @ApiCreatedResponse({
    description:
      'Enqueues an .xlsx import of the first sheet, with the same columns as the CSV import.',
  })
  @UseInterceptors(FileInterceptor('file'))
  importFile(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ImportAccountingFileDto,
    @UploadedFile() file: { buffer: Buffer; size: number } | undefined,
  ) {
    if (!file?.size) throw new BadRequestException('Choose a file');
    return this.csv.enqueueImport(tenant, query.resource, {
      xlsx: file.buffer.toString('base64'),
    });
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
    const format = fileName.split('.').pop() as AccountingExportFormat;
    res.setHeader(
      'Content-Type',
      fileName.endsWith('.xml')
        ? 'application/xml; charset=utf-8'
        : ACCOUNTING_EXPORT_TYPES[format],
    );
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(buffer);
  }
}
