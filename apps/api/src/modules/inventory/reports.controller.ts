import { Get, Headers, ParseUUIDPipe, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { PdfService, safeFileName, sendPdf } from '../../core/pdf';
import { nearExpiryPdf, stockOnHandPdf } from './prints/stock.print';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { StockLedgerQueryDto, StockQueryDto } from './dto/stock-query.dto';
import { NearExpiryQueryDto } from './dto/lots.dto';
import { LotsService } from './lots.service';
import { StockJournalService } from './stock-journal.service';
import { StockQueryService } from './stock-query.service';

@TenantModuleController('inventory', 'inventory/reports')
export class ReportsController {
  constructor(
    private readonly query: StockQueryService,
    private readonly journal: StockJournalService,
    private readonly pdf: PdfService,
    private readonly lots: LotsService,
  ) {}

  @Get('stock-on-hand')
  @Permissions('inventory:reports:read')
  onHand(@CurrentTenant() t: TenantContext, @Query() q: StockQueryDto) {
    return this.query.onHand(t, q);
  }

  @Get('stock-on-hand/pdf')
  @Permissions('inventory:reports:read')
  async onHandPdf(
    @CurrentTenant() t: TenantContext,
    @Query() q: StockQueryDto,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const data = await this.query.onHand(t, {
      ...q,
      limit: this.pdf.maxRows,
      offset: 0,
    });
    const doc = stockOnHandPdf(data, this.pdf.localeFor(lang));
    sendPdf(
      res,
      await this.pdf.render(t, doc),
      safeFileName(doc.fileName, 'report'),
    );
  }

  @Get('near-expiry')
  @Permissions('inventory:reports:read')
  nearExpiry(
    @CurrentTenant() t: TenantContext,
    @Query() q: NearExpiryQueryDto,
  ) {
    return this.lots.nearExpiry(t, q);
  }

  @Get('near-expiry/pdf')
  @Permissions('inventory:reports:read')
  async nearExpiryPrint(
    @CurrentTenant() t: TenantContext,
    @Query() q: NearExpiryQueryDto,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const data = await this.lots.nearExpiry(t, {
      ...q,
      limit: this.pdf.maxRows,
      offset: 0,
    });
    const doc = nearExpiryPdf(data, this.pdf.localeFor(lang));
    sendPdf(
      res,
      await this.pdf.render(t, doc),
      safeFileName(doc.fileName, 'report'),
    );
  }

  @Get('near-expiry/csv')
  @Permissions('inventory:reports:read')
  async nearExpiryCsv(
    @CurrentTenant() t: TenantContext,
    @Query() q: NearExpiryQueryDto,
    @Res() res: Response,
  ) {
    const data = await this.lots.nearExpiry(t, {
      ...q,
      limit: this.pdf.maxRows,
      offset: 0,
    });
    const cell = (v: string | number | null | undefined) => {
      const s = v == null ? '' : String(v);
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const header = [
      'Lot No',
      'SKU',
      'Item',
      'Warehouse',
      'Expiry Date',
      'Days Left',
      'Quantity',
      'Unit',
      'Value (Minor)',
      'Currency',
    ];
    const lines = [
      header.map(cell).join(','),
      ...data.rows.map((r) =>
        [
          r.lotNo,
          r.sku,
          r.item,
          r.warehouse,
          r.expiryDate,
          r.daysLeft,
          r.quantity,
          r.unit,
          r.valueMinor,
          r.currency,
        ]
          .map(cell)
          .join(','),
      ),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="near-expiry.csv"',
    );
    res.send(lines.join('\r\n'));
  }

  @Get('stock-reconciliation')
  @Permissions('inventory:reports:read')
  reconcile(@CurrentTenant() t: TenantContext) {
    return this.journal.reconcile(t);
  }

  @Get('stock-ledger')
  @Permissions('inventory:reports:read')
  ledger(@CurrentTenant() t: TenantContext, @Query() q: StockLedgerQueryDto) {
    return this.query.ledger(t, q);
  }

  @Get('valuation')
  @Permissions('inventory:reports:read')
  valuation(
    @CurrentTenant() t: TenantContext,
    @Query('asOf') asOf?: string,
    @Query('itemId') itemId?: string,
    @Query('warehouseId') warehouseId?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.query.valuation(t, {
      asOf,
      itemId,
      warehouseId,
      limit: limit ? Number(limit) : undefined,
      offset: offset ? Number(offset) : undefined,
    });
  }

  @Get('reorder')
  @Permissions('inventory:reports:read')
  reorder(
    @CurrentTenant() t: TenantContext,
    @Query('warehouseId') warehouseId?: string,
    @Query('branchId', new ParseUUIDPipe({ optional: true }))
    branchId?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.query.reorder(t, {
      warehouseId,
      branchId,
      limit: limit ? Number(limit) : undefined,
      offset: offset ? Number(offset) : undefined,
    });
  }

  @Get('in-transit')
  @Permissions('inventory:reports:read')
  inTransit(
    @CurrentTenant() t: TenantContext,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.query.inTransit(t, {
      limit: limit ? Number(limit) : undefined,
      offset: offset ? Number(offset) : undefined,
    });
  }

  @Get('transfer-register')
  @Permissions('inventory:reports:read')
  transferRegister(
    @CurrentTenant() t: TenantContext,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.query.transferRegister(t, {
      status,
      from,
      to,
      limit: limit ? Number(limit) : undefined,
      offset: offset ? Number(offset) : undefined,
    });
  }
}
