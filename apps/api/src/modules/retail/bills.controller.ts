import { issuerOf } from './invoice-snapshot';
import { BillListQueryDto } from './dto/list.dto';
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
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { PdfService, safeFileName, sendPdf } from '../../core/pdf';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { BillsService } from './bills.service';
import { BillPreviewDto, CreateBillDto, ReturnBillDto } from './dto/retail.dto';
import { receipt, RECEIPT_WIDTHS } from './domain/escpos';
import { ReceiptQueryDto } from './dto/receipt.dto';
import { receiptRows } from './prints/receipt.print';
import { invoicePdf } from './prints/invoice.print';
import { billPdf } from './prints/retail.print';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailBillDto } from './dto/billing.dto';
import { RetailSettingsService } from './settings.service';

const DEFAULT_WIDTH: (typeof RECEIPT_WIDTHS)[number] = 42;

/** Counter bills. A posted bill is never edited: a return takes the whole bill back. */
@TenantModuleController('retail', 'retail/bills')
export class BillsController {
  constructor(
    private readonly bills: BillsService,
    private readonly pdf: PdfService,
    private readonly settings: RetailSettingsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Who has billed in the reader's branches, to filter the list by. */
  @Get('cashiers')
  @Permissions('retail:bills:read')
  cashiers(@CurrentTenant() t: TenantContext) {
    return this.bills.cashiers(t);
  }

  @Get()
  @Permissions('retail:bills:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: BillListQueryDto) {
    return this.bills.list(t, q);
  }

  @Post('preview')
  @HttpCode(200)
  @Permissions('retail:bills:read')
  @ApiOkResponse({
    description: 'Amounts and tax for a draft bill; nothing is posted.',
  })
  preview(@CurrentTenant() t: TenantContext, @Body() dto: BillPreviewDto) {
    return this.bills.preview(t, dto);
  }

  @Post()
  @Permissions('retail:bills:create')
  @ApiCreatedResponse({
    description: 'Posts the sale and issues the stock in one transaction.',
  })
  create(@CurrentTenant() t: TenantContext, @Body() dto: CreateBillDto) {
    return this.bills.create(t, dto);
  }

  /** The till receipt as printer bytes; the drawer opens only for a new bill that took cash. */
  @Get(':id/escpos')
  @Permissions('retail:bills:read')
  async escposOf(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ReceiptQueryDto,
  ) {
    const bill = await this.bills.get(t, id);
    const rows = receiptRows(
      bill,
      await this.pdf.brandOf(t, issuerOf(bill)),
      (await this.settings.get(t)).receiptTerms,
    );
    const kick = q.drawer === 'true' && (await this.bills.tookCash(t, id));
    return {
      data: receipt(rows, q.columns ?? DEFAULT_WIDTH, kick).toString('base64'),
    };
  }

  @Get(':id/pdf')
  @Permissions('retail:bills:read')
  async pdfOf(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const bill = await this.bills.get(t, id);
    const doc = billPdf(
      bill,
      this.pdf.localeFor(lang),
      await this.settings.get(t),
    );
    sendPdf(
      res,
      await this.pdf.render(t, { ...doc, ...issuerOf(bill) }),
      safeFileName(doc.fileName, 'bill'),
    );
  }

  /** The full-page tax invoice (or bill of supply); `:id/pdf` stays the till receipt. */
  @Get(':id/invoice')
  @Permissions('retail:bills:read')
  async invoiceOf(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const bill = await this.bills.get(t, id);
    const doc = invoicePdf(
      bill,
      await this.settings.get(t),
      this.pdf.localeFor(lang),
    );
    sendPdf(
      res,
      await this.pdf.render(t, { ...doc, ...issuerOf(bill) }),
      safeFileName(doc.fileName, 'invoice'),
    );
  }

  /** Sends the invoice PDF to an address the user types; nothing is sent on its own. */
  @Post(':id/email')
  @HttpCode(202)
  @Permissions('retail:bills:create')
  async email(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EmailBillDto,
  ) {
    this.notifications.assertEnabled(t);
    const bill = await this.bills.get(t, id);
    const doc = invoicePdf(
      bill,
      await this.settings.get(t),
      this.pdf.localeFor(undefined),
    );
    await this.notifications.sendEmail(
      t,
      dto.to,
      `${doc.title} ${bill.number}`,
      `Please find ${doc.title.toLowerCase()} ${bill.number} attached.`,
      [
        {
          filename: `${doc.fileName}.pdf`,
          content: await this.pdf.render(t, { ...doc, ...issuerOf(bill) }),
        },
      ],
    );
    return { queued: true };
  }

  @Get(':id')
  @Permissions('retail:bills:read')
  get(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.bills.get(t, id);
  }

  @Post(':id/return')
  @HttpCode(200)
  @Permissions('retail:bills:return')
  returnBill(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReturnBillDto,
  ) {
    return this.bills.returnBill(t, id, dto);
  }
}
