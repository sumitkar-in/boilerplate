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
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import { PdfService, safeFileName, sendPdf } from '../../core/pdf';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { BillsService } from './bills.service';
import { BillPreviewDto, CreateBillDto, ReturnBillDto } from './dto/retail.dto';
import { billPdf } from './prints/retail.print';

/** Counter bills. A posted bill is never edited: a return takes the whole bill back. */
@TenantModuleController('retail', 'retail/bills')
export class BillsController {
  constructor(
    private readonly bills: BillsService,
    private readonly pdf: PdfService,
  ) {}

  @Get()
  @Permissions('retail:bills:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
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

  @Get(':id/pdf')
  @Permissions('retail:bills:read')
  async pdfOf(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const doc = billPdf(await this.bills.get(t, id), this.pdf.localeFor(lang));
    sendPdf(
      res,
      await this.pdf.render(t, doc),
      safeFileName(doc.fileName, 'bill'),
    );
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
