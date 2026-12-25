import {
  Body,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { PdfService, safeFileName, sendPdf } from '../../core/pdf';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { PartiesService } from '../accounting';
import { NotificationsService } from '../notifications/notifications.service';
import { DocumentsService } from './documents.service';
import {
  ConvertDto,
  CreateDocumentDto,
  DocumentBodyDto,
  EmailDto,
  DocumentsQueryDto,
  RecurringActiveDto,
  RecurringDto,
  SalesSettingsDto,
} from './dto/sales.dto';
import { salesPdf } from './prints/sales.print';
import { RecurringService } from './recurring.service';

/** Quotations, orders, challans and recurring invoices. */
@TenantModuleController('sales', 'sales')
export class SalesController {
  constructor(
    private readonly documents: DocumentsService,
    private readonly recurring: RecurringService,
    private readonly parties: PartiesService,
    private readonly pdf: PdfService,
    private readonly notifications: NotificationsService,
  ) {}

  @Get('settings')
  @Permissions('sales:settings:read')
  settings(@CurrentTenant() t: TenantContext) {
    return this.documents.settings(t);
  }

  @Put('settings')
  @Permissions('sales:settings:update')
  updateSettings(
    @CurrentTenant() t: TenantContext,
    @Body() dto: SalesSettingsDto,
  ) {
    return this.documents.updateSettings(t, dto);
  }

  @Get('documents')
  @Permissions('sales:documents:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: DocumentsQueryDto) {
    return this.documents.list(t, q.kind, q);
  }

  @Post('documents')
  @Permissions('sales:documents:create')
  create(@CurrentTenant() t: TenantContext, @Body() dto: CreateDocumentDto) {
    return this.documents.create(t, dto);
  }

  @Get('documents/:id')
  @Permissions('sales:documents:read')
  get(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.documents.get(t, id);
  }

  @Put('documents/:id')
  @Permissions('sales:documents:update')
  update(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DocumentBodyDto,
  ) {
    return this.documents.update(t, id, dto);
  }

  @Post('documents/:id/cancel')
  @HttpCode(200)
  @Permissions('sales:documents:update')
  cancel(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.documents.cancel(t, id);
  }

  @Post('documents/:id/submit')
  @HttpCode(200)
  @Permissions('sales:documents:update')
  submit(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.documents.submit(t, id);
  }

  @Post('documents/:id/convert')
  @HttpCode(200)
  @Permissions('sales:documents:convert')
  convert(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConvertDto,
  ) {
    return this.documents.convert(t, id, dto);
  }

  @Get('documents/:id/pdf')
  @Permissions('sales:documents:read')
  async pdfOf(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const { doc } = await this.print(t, id, lang);
    sendPdf(
      res,
      await this.pdf.render(t, doc),
      safeFileName(doc.fileName, 'document'),
    );
  }

  @Post('documents/:id/email')
  @HttpCode(202)
  @Permissions('sales:documents:update')
  async email(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EmailDto,
  ) {
    this.notifications.assertEnabled(t);
    const { doc } = await this.print(t, id, undefined);
    await this.notifications.sendEmail(
      t,
      dto.to,
      doc.title,
      `Please find ${doc.title} attached.`,
      [
        {
          filename: `${doc.fileName}.pdf`,
          content: await this.pdf.render(t, doc),
        },
      ],
    );
    return { queued: true };
  }

  private async print(t: TenantContext, id: string, lang: string | undefined) {
    const found = await this.documents.get(t, id);
    const party = found.partyId
      ? await this.parties.contact(t, found.partyId)
      : null;
    const doc = salesPdf(
      found,
      party?.name ?? null,
      this.pdf.localeFor(lang),
      (await this.documents.settings(t)).documentTerms,
    );
    return { doc: { ...doc, branchId: found.branchId } };
  }

  @Get('recurring')
  @Permissions('sales:recurring:read')
  schedules(@CurrentTenant() t: TenantContext) {
    return this.recurring.list(t);
  }

  @Post('recurring')
  @Permissions('sales:recurring:create')
  addSchedule(@CurrentTenant() t: TenantContext, @Body() dto: RecurringDto) {
    return this.recurring.create(t, dto);
  }

  @Patch('recurring/:id')
  @Permissions('sales:recurring:update')
  setSchedule(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecurringActiveDto,
  ) {
    return this.recurring.setActive(t, id, dto.isActive);
  }
}
