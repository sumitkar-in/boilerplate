import { Get, Headers, Param, ParseUUIDPipe, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { PdfService, safeFileName, sendPdf } from '../../core/pdf';
import { billPdf, type BillPrint } from './prints/bill.print';
import { ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { MsmeDuesQueryDto } from './dto/msme.dto';
import { MsmeService } from './msme.service';
import { BillsService } from './bills.service';
import { BillsQueryDto } from './dto/bills-query.dto';

/** Bills are read-only here: they are created by posting a voucher line with a `bill` block. */
@TenantModuleController('accounting', 'accounting/bills')
export class BillsController {
  constructor(
    private readonly msme: MsmeService,
    private readonly bills: BillsService,
    private readonly pdf: PdfService,
  ) {}

  @Get()
  @Permissions('accounting:bills:read')
  @ApiOkResponse({
    description:
      'Bills by due date with party, status and outstanding amount, paged on the server.',
  })
  list(@CurrentTenant() tenant: TenantContext, @Query() q: BillsQueryDto) {
    return this.bills.list(tenant, q);
  }

  @Get('msme-dues')
  @Permissions('accounting:bills:read')
  @ApiOkResponse({
    description:
      'Unpaid bills of micro and small suppliers, with the last day to pay each.',
  })
  msmeDues(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: MsmeDuesQueryDto,
  ) {
    return this.msme.dues(tenant, q);
  }

  @Get(':id/pdf')
  @Permissions('accounting:bills:read')
  @ApiOkResponse({
    description: 'The bill as a PDF with the company letterhead.',
  })
  async pdfOf(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const bill = await this.bills.findOne(tenant, id);
    const doc = billPdf(bill as unknown as BillPrint, this.pdf.localeFor(lang));
    sendPdf(
      res,
      await this.pdf.render(tenant, {
        ...doc,
        branchId: (bill as { branchId?: string | null }).branchId,
      }),
      safeFileName(doc.fileName, 'bill'),
    );
  }

  @Get(':id')
  @Permissions('accounting:bills:read')
  @ApiOkResponse({ description: 'One bill.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.bills.findOne(tenant, id);
  }
}
