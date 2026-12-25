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
import { PdfService, safeFileName, sendPdf } from '../../core/pdf';
import { transferPdf } from './prints/stock.print';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CreateTransferDto, ReceiveTransferDto } from './dto/transfer.dto';
import { TransfersService } from './transfers.service';

/** Transfers between warehouses, with a goods received note (GRN) at the destination. */
@TenantModuleController('inventory', 'inventory/transfers')
export class TransfersController {
  constructor(
    private readonly service: TransfersService,
    private readonly pdf: PdfService,
  ) {}

  @Get()
  @Permissions('inventory:documents:read')
  @ApiOkResponse({ description: 'Transfers, newest first; filter by status.' })
  list(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.service.list(t, q);
  }

  @Get(':id/pdf')
  @Permissions('inventory:documents:read')
  @ApiOkResponse({
    description:
      'The dispatch note, or the goods received note once goods have arrived.',
  })
  async pdfOf(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const data = await this.service.printData(t, id);
    const doc = transferPdf(data, this.pdf.localeFor(lang));
    sendPdf(
      res,
      await this.pdf.render(t, { ...doc, branchId: data.branchId }),
      safeFileName(doc.fileName, 'transfer'),
    );
  }

  @Get(':id')
  @Permissions('inventory:documents:read')
  get(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(t, id);
  }

  @Post()
  @Permissions('inventory:documents:create')
  @ApiCreatedResponse({
    description: 'Dispatches stock from one warehouse towards another.',
  })
  dispatch(@CurrentTenant() t: TenantContext, @Body() dto: CreateTransferDto) {
    return this.service.dispatch(t, dto);
  }

  @Post(':id/receive')
  @HttpCode(200)
  @Permissions('inventory:documents:create')
  @ApiOkResponse({
    description:
      'Goods received note: books what arrived at the destination and writes off any shortage.',
  })
  receive(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReceiveTransferDto,
  ) {
    return this.service.receive(t, id, dto);
  }
}
