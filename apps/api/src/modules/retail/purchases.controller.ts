import { BranchListQueryDto } from './dto/list.dto';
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
import { CreateGrnDto, CreatePurchaseDto } from './dto/retail.dto';
import { PurchasePreviewDto } from './dto/returns.dto';
import { GrnsService } from './grns.service';
import { purchasePdf } from './prints/retail.print';
import { PurchasesService } from './purchases.service';

/** Purchase entries (the supplier bill) and the goods received against them. */
@TenantModuleController('retail', 'retail/purchases')
export class PurchasesController {
  constructor(
    private readonly purchases: PurchasesService,
    private readonly grns: GrnsService,
    private readonly pdf: PdfService,
  ) {}

  @Get()
  @Permissions('retail:purchases:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: BranchListQueryDto) {
    return this.purchases.list(t, q);
  }

  @Post()
  @Permissions('retail:purchases:create')
  create(@CurrentTenant() t: TenantContext, @Body() dto: CreatePurchaseDto) {
    return this.purchases.create(t, dto);
  }

  @Post('preview')
  @HttpCode(200)
  @Permissions('retail:purchases:read')
  preview(@CurrentTenant() t: TenantContext, @Body() dto: PurchasePreviewDto) {
    return this.purchases.preview(t, dto);
  }

  @Get(':id/pdf')
  @Permissions('retail:purchases:read')
  async pdfOf(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const found = await this.purchases.get(t, id);
    const doc = purchasePdf(found, this.pdf.localeFor(lang));
    sendPdf(
      res,
      await this.pdf.render(t, { ...doc, branchId: found.branchId }),
      safeFileName(doc.fileName, 'purchase'),
    );
  }

  @Get(':id')
  @Permissions('retail:purchases:read')
  get(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.purchases.get(t, id);
  }

  @Post(':id/receive')
  @Permissions('retail:grns:create')
  receive(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateGrnDto,
  ) {
    return this.grns.create(t, id, dto);
  }
}
