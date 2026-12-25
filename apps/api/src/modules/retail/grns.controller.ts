import { BranchListQueryDto } from './dto/list.dto';
import { Get, Headers, Param, ParseUUIDPipe, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { PdfService, safeFileName, sendPdf } from '../../core/pdf';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { GrnsService } from './grns.service';
import { grnPdf } from './prints/retail.print';

/** Goods received notes are made by receiving a purchase; here they are listed and printed. */
@TenantModuleController('retail', 'retail/grns')
export class GrnsController {
  constructor(
    private readonly grns: GrnsService,
    private readonly pdf: PdfService,
  ) {}

  @Get()
  @Permissions('retail:grns:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: BranchListQueryDto) {
    return this.grns.list(t, q);
  }

  @Get(':id/pdf')
  @Permissions('retail:grns:read')
  async pdfOf(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const found = await this.grns.get(t, id);
    const doc = grnPdf(found, this.pdf.localeFor(lang));
    sendPdf(
      res,
      await this.pdf.render(t, { ...doc, branchId: found.branchId }),
      safeFileName(doc.fileName, 'grn'),
    );
  }

  @Get(':id')
  @Permissions('retail:grns:read')
  get(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.grns.get(t, id);
  }
}
