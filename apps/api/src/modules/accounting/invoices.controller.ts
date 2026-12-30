import {
  Body,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ExpenseSuggestionDto } from './dto/expense-suggestion.dto';
import { ExpenseSuggestService } from './expense-suggest.service';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  ExpenseDto,
  PurchaseInvoiceDto,
  PurchaseReturnDto,
  SalesInvoiceDto,
  SalesReturnDto,
} from './dto/invoice.dto';
import { DraftApprovalService } from './draft-approval.service';
import { InvoicesService } from './invoices.service';
import type { Response } from 'express';
import { PdfService, safeFileName, sendPdf } from '../../core/pdf';
import { DefaultsService } from './defaults.service';
import { InvoicePrintService } from './invoice-print.service';
import { taxInvoicePdf } from './prints/tax-invoice.print';
import { AccountingSettingsService } from './settings.service';
import { VoucherDraftsService } from './voucher-drafts.service';

/**
 * Invoice and expense entry. Each call posts one voucher through the posting engine, so the permission is the
 * one for posting vouchers. Corrections are reversals (POST vouchers/:id/reverse), never edits.
 */
@TenantModuleController('accounting', 'accounting')
export class InvoicesController {
  constructor(
    private readonly invoices: InvoicesService,
    private readonly approval: DraftApprovalService,
    private readonly suggestions: ExpenseSuggestService,
    private readonly drafts: VoucherDraftsService,
    private readonly settings: AccountingSettingsService,
    private readonly prints: InvoicePrintService,
    private readonly defaults: DefaultsService,
    private readonly pdf: PdfService,
  ) {}

  @Post('invoices/sales')
  @Permissions('accounting:vouchers:create')
  @ApiCreatedResponse({
    description:
      "Posts a sales invoice: debits the customer's receivable, credits the income ledgers, and creates a receivable bill numbered with the voucher number. While sales invoices need approval, a draft waits instead.",
  })
  async sales(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: SalesInvoiceDto,
  ) {
    await this.settings.assertEntryDate(tenant, dto.date);
    return (
      (await this.forApproval(tenant, 'sales', dto)) ??
      this.invoices.sales(tenant, dto)
    );
  }

  @Get('invoices/:id/pdf')
  @Permissions('accounting:vouchers:read')
  @ApiOkResponse({
    description: 'The tax invoice or credit note to hand to the customer.',
  })
  async pdfOf(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const found = await this.prints.printData(tenant, id);
    const { print } = await this.defaults.get(tenant);
    const doc = taxInvoicePdf(found, this.pdf.localeFor(lang), {
      ...print,
      // The title set for vouchers is not the name of a tax invoice.
      title: null,
    });
    sendPdf(
      res,
      await this.pdf.render(tenant, doc),
      safeFileName(doc.fileName, 'invoice'),
    );
  }

  @Post('invoices/sales-return')
  @Permissions('accounting:vouchers:create')
  @ApiCreatedResponse({
    description:
      "Posts a sales return (credit note): debits income and output tax ledgers, credits the customer's receivable as an unallocated settlement, and optionally returns stock items to a warehouse.",
  })
  async salesReturn(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: SalesReturnDto,
  ) {
    await this.approval.assertDocumentPost(tenant, 'credit_note');
    await this.settings.assertEntryDate(tenant, dto.date);
    return this.invoices.salesReturn(tenant, dto);
  }

  @Post('invoices/purchase')
  @Permissions('accounting:vouchers:create')
  @ApiCreatedResponse({
    description:
      "Posts a purchase invoice: debits the expense or asset ledgers, credits the vendor's payable, and creates a payable bill with the vendor's invoice number. While purchase invoices need approval, a draft waits instead.",
  })
  async purchase(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: PurchaseInvoiceDto,
  ) {
    await this.settings.assertEntryDate(tenant, dto.date);
    return (
      (await this.forApproval(tenant, 'purchase', dto)) ??
      this.invoices.purchase(tenant, dto)
    );
  }

  /** While its kind needs approval an invoice waits as a draft; otherwise nothing is done here. */
  private async forApproval(
    tenant: TenantContext,
    kind: 'sales' | 'purchase',
    dto: SalesInvoiceDto | PurchaseInvoiceDto,
  ) {
    if (!(await this.approval.requires(tenant, kind))) return undefined;
    const { date, narration, idempotencyKey, ...rest } = dto;
    const draft = await this.drafts.raise(tenant, {
      kind,
      date,
      narration,
      idempotencyKey,
      document: {
        type: kind,
        input: await this.invoices.resolveEntry(tenant, kind, rest),
      },
    });
    return { ...draft, awaitingApproval: true };
  }

  @Post('invoices/purchase-return')
  @Permissions('accounting:vouchers:create')
  @ApiCreatedResponse({
    description:
      "Posts a purchase return (debit note): debits the vendor's payable as an unallocated settlement, credits expense/asset and input tax ledgers, and optionally issues returned stock items out of a warehouse.",
  })
  async purchaseReturn(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: PurchaseReturnDto,
  ) {
    await this.approval.assertDocumentPost(tenant, 'debit_note');
    await this.settings.assertEntryDate(tenant, dto.date);
    return this.invoices.purchaseReturn(tenant, dto);
  }

  @Get('expense-suggestion')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Permissions('accounting:vouchers:create')
  suggestExpense(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: ExpenseSuggestionDto,
  ) {
    return this.suggestions.suggest(tenant, q.text);
  }

  @Post('expenses')
  @Permissions('accounting:vouchers:create')
  @ApiCreatedResponse({
    description:
      'Books an expense, paid now from cash or bank (no bill) or on credit to a vendor (a payable bill).',
  })
  async expense(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: ExpenseDto,
  ) {
    // Anything not on credit is paid now, whether or not it names the account (a default may supply it).
    await this.approval.assertDocumentPost(tenant, 'expense');
    await this.settings.assertEntryDate(tenant, dto.date);
    if (!dto.partyId) await this.approval.assertPaidExpense(tenant);
    return this.invoices.expense(tenant, dto);
  }
}
