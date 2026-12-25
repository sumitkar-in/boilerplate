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
import type { Response } from 'express';
import { PdfService, safeFileName, sendPdf } from '../../core/pdf';
import { stockDocumentPdf } from './prints/stock.print';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { ReverseStockDocumentDto, StockDocumentDto } from './dto/stock.dto';
import { StockQueryService } from './stock-query.service';
import { StockService } from './stock.service';

/** Stock documents. There is no edit or delete: a wrong document is reversed. */
@TenantModuleController('inventory', 'inventory/documents')
export class DocumentsController {
  constructor(
    private readonly stock: StockService,
    private readonly query: StockQueryService,
    private readonly pdf: PdfService,
  ) {}

  @Get()
  @Permissions('inventory:documents:read')
  list(@CurrentTenant() tenant: TenantContext, @Query() q: ListQueryDto) {
    return this.query.documents(tenant, q);
  }

  @Get(':id/pdf')
  @Permissions('inventory:documents:read')
  async pdfOf(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const data = await this.query.document(tenant, id);
    const doc = stockDocumentPdf(data, this.pdf.localeFor(lang));
    sendPdf(
      res,
      await this.pdf.render(tenant, { ...doc, branchId: data.branchId }),
      safeFileName(doc.fileName, 'stock'),
    );
  }

  @Get(':id')
  @Permissions('inventory:documents:read')
  get(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.query.document(tenant, id);
  }

  @Post('opening')
  @Permissions('inventory:documents:create')
  opening(@CurrentTenant() t: TenantContext, @Body() dto: StockDocumentDto) {
    return this.stock.post(t, 'opening', dto);
  }

  @Post('receipts')
  @Permissions('inventory:documents:create')
  receipt(@CurrentTenant() t: TenantContext, @Body() dto: StockDocumentDto) {
    return this.stock.post(t, 'receipt', dto);
  }

  @Post('issues')
  @Permissions('inventory:documents:create')
  issue(@CurrentTenant() t: TenantContext, @Body() dto: StockDocumentDto) {
    return this.stock.post(t, 'issue', dto);
  }

  /** Stock used up inside the business, not sold. */
  @Post('consumptions')
  @Permissions('inventory:documents:create')
  consume(@CurrentTenant() t: TenantContext, @Body() dto: StockDocumentDto) {
    return this.stock.post(t, 'consumption', dto);
  }

  @Post('adjustments')
  @Permissions('inventory:documents:create')
  adjust(@CurrentTenant() t: TenantContext, @Body() dto: StockDocumentDto) {
    return this.stock.post(t, 'adjustment', dto);
  }

  @Post(':id/reverse')
  @Permissions('inventory:documents:reverse')
  reverse(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReverseStockDocumentDto,
  ) {
    return this.stock.reverse(tenant, id, dto);
  }
}
