import { DefaultsService } from './defaults.service';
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
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { PdfService, safeFileName, sendPdf } from '../../core/pdf';
import { voucherPdf } from './prints/voucher.print';
import { PostVoucherDto, ReverseVoucherDto } from './dto/post-voucher.dto';
import { DraftApprovalService } from './draft-approval.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import { reversalDate } from './domain/reversal';
import { VoucherDraftsService } from './voucher-drafts.service';
import { PostingService } from './posting.service';
import { toPostInput } from './voucher-input';
import { VoucherListQueryDto } from './dto/voucher-list-query.dto';
import { VoucherListService } from './voucher-list.service';
import { AccountingSettingsService } from './settings.service';
import { postResultToApi, VouchersService } from './vouchers.service';

const toApi = postResultToApi;

/** Vouchers are append-only: there is no update or delete route, corrections are reversals. */
@TenantModuleController('accounting', 'accounting/vouchers')
export class VouchersController {
  constructor(
    private readonly defaults: DefaultsService,
    private readonly vouchers: VouchersService,
    private readonly posting: PostingService,
    private readonly pdf: PdfService,
    private readonly settings: AccountingSettingsService,
    private readonly list: VoucherListService,
    private readonly approval: DraftApprovalService,
    private readonly drafts: VoucherDraftsService,
    private readonly clock: TenantClock,
  ) {}

  @Get()
  @Permissions('accounting:vouchers:read')
  @ApiOkResponse({
    description: 'Lists vouchers with search, filters, sorting and pagination.',
  })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.vouchers.findAll(tenant, query);
  }

  @Get('list')
  @Permissions('accounting:vouchers:read')
  @ApiOkResponse({
    description: 'Posted vouchers and unposted drafts, newest first.',
  })
  combined(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: VoucherListQueryDto,
  ) {
    return this.list.list(tenant, query);
  }

  @Post()
  @Permissions('accounting:vouchers:create')
  @ApiCreatedResponse({
    description:
      'Posts a balanced voucher. Repeating the same idempotency key returns the original.',
  })
  async post(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: PostVoucherDto,
  ) {
    await this.approval.assertDirectPost(tenant, dto.voucherTypeId);
    await this.settings.assertEntryDate(tenant, dto.voucherDate);
    return toApi(
      await this.posting.post(tenant, toPostInput(dto, dto.idempotencyKey)),
    );
  }

  @Get(':id')
  @Permissions('accounting:vouchers:read')
  @ApiOkResponse({ description: 'A voucher with its lines.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.vouchers.detail(tenant, id);
  }

  @Get(':id/pdf')
  @Permissions('accounting:vouchers:read')
  @ApiOkResponse({
    description: 'The voucher as a PDF with the company letterhead.',
  })
  async pdfOf(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const found = await this.vouchers.printData(tenant, id);
    const { print } = await this.defaults.get(tenant);
    const doc = voucherPdf(found, this.pdf.localeFor(lang), print);
    sendPdf(
      res,
      await this.pdf.render(tenant, { ...doc, branchId: found.branchId }),
      safeFileName(doc.fileName, 'voucher'),
    );
  }

  @Post(':id/reverse')
  @HttpCode(201)
  @Permissions('accounting:vouchers:reverse')
  @ApiCreatedResponse({
    description:
      'Posts the opposite voucher. A voucher is reversed at most once. While reversals need approval, a draft waits instead.',
  })
  async reverse(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReverseVoucherDto,
  ) {
    if (await this.approval.requires(tenant, 'reversal')) {
      // Reads as not found outside the caller's branches.
      const original = await this.vouchers.detail(tenant, id);
      const draft = await this.drafts.raise(tenant, {
        kind: 'reversal',
        date:
          dto.voucherDate ??
          reversalDate(original.voucherDate, await this.clock.today(tenant)),
        narration: dto.narration,
        idempotencyKey: dto.idempotencyKey,
        document: { type: 'reversal', originalVoucherId: id },
      });
      return { ...draft, awaitingApproval: true };
    }
    return toApi(await this.posting.reverse(tenant, id, dto));
  }
}
