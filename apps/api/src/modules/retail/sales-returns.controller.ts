import { BranchListQueryDto } from './dto/list.dto';
import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Headers,
  Res,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { ExchangeService } from './exchange.service';
import {
  CreateSalesReturnDto,
  ExchangeDto,
  ReturnPreviewDto,
} from './dto/returns.dto';
import { SalesReturnsService } from './sales-returns.service';
import { ReturnsService } from './returns.service';
import type { Response } from 'express';
import { PdfService, safeFileName, sendPdf } from '../../core/pdf';
import { returnPdf } from './prints/retail.print';

/** Items of a bill coming back; each return is its own posted document. */
@TenantModuleController('retail', 'retail/sales-returns')
export class SalesReturnsController {
  constructor(
    private readonly sales: SalesReturnsService,
    private readonly returns: ReturnsService,
    private readonly pdf: PdfService,
    private readonly exchanges: ExchangeService,
  ) {}

  @Get()
  @Permissions('retail:bills:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: BranchListQueryDto) {
    return this.returns.list(t, 'sale', q);
  }

  @Get('source/:billId')
  @Permissions('retail:bills:read')
  source(
    @CurrentTenant() t: TenantContext,
    @Param('billId', ParseUUIDPipe) id: string,
  ) {
    return this.sales.source(t, id);
  }

  @Post('source/:billId/preview')
  @HttpCode(200)
  @Permissions('retail:bills:read')
  preview(
    @CurrentTenant() t: TenantContext,
    @Param('billId', ParseUUIDPipe) id: string,
    @Body() dto: ReturnPreviewDto,
  ) {
    return this.sales.preview(t, id, dto.lines);
  }

  @Post('source/:billId')
  @Permissions('retail:bills:return')
  create(
    @CurrentTenant() t: TenantContext,
    @Param('billId', ParseUUIDPipe) id: string,
    @Body() dto: CreateSalesReturnDto,
  ) {
    return this.sales.create(t, id, dto);
  }

  /** Both rights: an exchange takes goods back and bills others. */
  @Post('source/:billId/exchange')
  @Permissions('retail:bills:return', 'retail:bills:create')
  exchange(
    @CurrentTenant() t: TenantContext,
    @Param('billId', ParseUUIDPipe) id: string,
    @Body() dto: ExchangeDto,
  ) {
    return this.exchanges.create(t, id, dto);
  }

  @Get(':id/pdf')
  @Permissions('retail:bills:read')
  async pdfOf(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const found = await this.returns.get(t, 'sale', id);
    const doc = returnPdf(found, this.pdf.localeFor(lang));
    sendPdf(
      res,
      await this.pdf.render(t, { ...doc, branchId: found.branchId }),
      safeFileName(doc.fileName, 'sales-return'),
    );
  }

  @Get(':id')
  @Permissions('retail:bills:read')
  get(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.returns.get(t, 'sale', id);
  }
}
