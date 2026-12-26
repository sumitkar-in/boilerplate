import {
  Body,
  Get,
  Headers,
  HttpCode,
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
  PayWeekDto,
  ReverseWeeklyDto,
  WeekDto,
  WeeklyFileDto,
} from './dto/claim.dto';
import { PayrollCsvService } from './payroll-csv.service';
import { wageSlipPdf } from './prints/weekly.print';
import { WeeklyDocumentsService } from './weekly-documents.service';
import { WeeklyPayService } from './weekly-pay.service';

@TenantModuleController('payroll')
export class WeeklyPayController {
  constructor(
    private readonly weekly: WeeklyPayService,
    private readonly documents: WeeklyDocumentsService,
    private readonly csv: PayrollCsvService,
    private readonly pdf: PdfService,
  ) {}

  @Get('weekly')
  @Permissions('payroll:runs:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: WeekDto) {
    return this.weekly.list(t, q.weekStart);
  }

  @Post('weekly')
  @Permissions('payroll:runs:run')
  prepare(@CurrentTenant() t: TenantContext, @Body() dto: WeekDto) {
    return this.weekly.prepare(t, dto);
  }

  @Post('weekly/pay')
  @Permissions('payroll:runs:approve')
  pay(@CurrentTenant() t: TenantContext, @Body() dto: PayWeekDto) {
    return this.weekly.pay(t, dto);
  }

  @Post('weekly/:id/reverse')
  @HttpCode(200)
  @Permissions('payroll:runs:approve')
  reverse(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReverseWeeklyDto,
  ) {
    return this.documents.reverse(t, id, dto.reason);
  }

  @Post('weekly/payment-file')
  @Permissions('payroll:runs:export')
  paymentFile(@CurrentTenant() t: TenantContext, @Body() dto: WeeklyFileDto) {
    return this.csv.weekly(t, dto.weekStart, dto.ledgerId);
  }

  @Post('weekly/batches/:batchId/file')
  @Permissions('payroll:runs:export')
  paymentFileAgain(
    @CurrentTenant() t: TenantContext,
    @Param('batchId', ParseUUIDPipe) batchId: string,
  ) {
    return this.csv.weeklyAgain(t, batchId);
  }

  @Get('weekly/:id/pdf')
  @Permissions('payroll:runs:read')
  async slip(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const { row, employeeName } = await this.documents.slip(t, id);
    const doc = wageSlipPdf({ ...row, employeeName }, this.pdf.localeFor(lang));
    sendPdf(
      res,
      await this.pdf.render(t, doc),
      safeFileName(doc.fileName, 'wage-slip'),
    );
  }
}
