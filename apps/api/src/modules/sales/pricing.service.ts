import { BadRequestException, Injectable } from '@nestjs/common';
import type { SalesDocumentKind } from '@boilerplate/contracts';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { BillsService, PurchasesService } from '../retail';
import { StockService } from '../inventory';
import type { DocumentBodyDto } from './dto/sales.dto';
import type { StoredLine } from './entities/sales';

/** Prices a document with Retail's own calculation, so a quotation and the bill made from it agree. */
@Injectable()
export class PricingService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly stock: StockService,
    private readonly bills: BillsService,
    private readonly purchases: PurchasesService,
  ) {}

  async price(
    tenant: TenantContext,
    kind: SalesDocumentKind,
    dto: Pick<
      DocumentBodyDto,
      | 'documentDate'
      | 'partyId'
      | 'branchId'
      | 'priceInclusive'
      | 'billDiscountMinor'
      | 'lines'
    >,
  ) {
    const totals =
      kind === 'purchase_order'
        ? await this.cost(tenant, dto)
        : await this.bills.preview(tenant, {
            billDate: dto.documentDate,
            partyId: dto.partyId,
            branchId: dto.branchId,
            priceInclusive: dto.priceInclusive,
            billDiscountMinor: dto.billDiscountMinor,
            lines: dto.lines,
          });
    const facts = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.stock.itemFacts(
        db,
        dto.lines.map((l) => l.itemId),
      ),
    );
    const lines: StoredLine[] = dto.lines.map((l, i) => ({
      itemId: l.itemId,
      sku: facts.get(l.itemId)?.sku ?? '',
      item: facts.get(l.itemId)?.name ?? '',
      quantity: l.quantity,
      unitPriceMinor: l.unitPriceMinor,
      discountMinor: l.discountMinor,
      taxCodeId: totals.taxCodeIds[i],
    }));
    return {
      currency: totals.currency,
      subtotalMinor: BigInt(totals.subtotalMinor),
      taxMinor: BigInt(totals.taxMinor),
      totalMinor: BigInt(totals.totalMinor),
      priceInclusive: totals.priceInclusive,
      lines,
    };
  }

  private async cost(
    tenant: TenantContext,
    dto: Pick<DocumentBodyDto, 'documentDate' | 'partyId' | 'lines'>,
  ) {
    if (!dto.partyId)
      throw new BadRequestException('Choose the supplier of the order');
    const priced = await this.purchases.preview(tenant, {
      partyId: dto.partyId,
      purchaseDate: dto.documentDate,
      lines: dto.lines.map((l) => ({
        itemId: l.itemId,
        quantity: l.quantity,
        unitCostMinor: l.unitPriceMinor,
        discountMinor: l.discountMinor,
        taxCodeId: l.taxCodeId,
      })),
    });
    return { ...priced, priceInclusive: false };
  }
}
