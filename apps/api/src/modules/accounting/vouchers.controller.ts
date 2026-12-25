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
import { PostingService } from './posting.service';
import { postResultToApi, VouchersService } from './vouchers.service';

const toApi = postResultToApi;

/** Vouchers are append-only: there is no update or delete route, corrections are reversals. */
@TenantModuleController('accounting', 'accounting/vouchers')
export class VouchersController {
  constructor(
    private readonly vouchers: VouchersService,
    private readonly posting: PostingService,
    private readonly pdf: PdfService,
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
    return toApi(
      await this.posting.post(tenant, {
        voucherTypeId: dto.voucherTypeId,
        seriesId: dto.seriesId,
        voucherDate: dto.voucherDate,
        currency: dto.currency,
        narration: dto.narration,
        branchId: dto.branchId,
        idempotencyKey: dto.idempotencyKey,
        lines: dto.lines.map((l) => ({
          ledgerId: l.ledgerId,
          side: l.side,
          minor: BigInt(l.minor),
          narration: l.narration,
          bill: l.bill,
          costCentres: l.costCentres?.map((c) => ({
            costCentreId: c.costCentreId,
            minor: BigInt(c.minor),
          })),
        })),
      }),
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
    const doc = voucherPdf(found, this.pdf.localeFor(lang));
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
      'Posts the opposite voucher. A voucher is reversed at most once.',
  })
  async reverse(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReverseVoucherDto,
  ) {
    return toApi(await this.posting.reverse(tenant, id, dto));
  }
}
