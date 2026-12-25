import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, eq, isNull, or } from 'drizzle-orm';
import {
  SALES_CONVERSIONS,
  type SalesDocumentKind,
} from '@boilerplate/contracts';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { NumberingService } from '../../core/numbering';
import { BranchAccessService, inScope } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { scopeCondition } from '../accounting';
import { BillsService, PurchasesService } from '../retail';
import type {
  ConvertDto,
  CreateDocumentDto,
  DocumentBodyDto,
  SalesSettingsDto,
} from './dto/sales.dto';
import {
  salesDocument,
  salesSettings,
  type StoredLine,
} from './entities/sales';
import { PricingService } from './pricing.service';

const LIST: ListQueryConfig = {
  fields: {
    number: salesDocument.number,
    documentDate: salesDocument.documentDate,
    status: salesDocument.status,
    createdAt: salesDocument.createdAt,
  },
  searchFields: ['number'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

const PREFIX = {
  quotation: 'quotationPrefix',
  proforma: 'proformaPrefix',
  sales_order: 'salesOrderPrefix',
  delivery_challan: 'deliveryChallanPrefix',
  purchase_order: 'purchaseOrderPrefix',
} as const;

export const documentToApi = (d: typeof salesDocument.$inferSelect) => ({
  ...d,
  subtotalMinor: d.subtotalMinor.toString(),
  taxMinor: d.taxMinor.toString(),
  totalMinor: d.totalMinor.toString(),
  billDiscountMinor: d.billDiscountMinor.toString(),
});

/** Documents that agree a sale or a purchase without posting it; converting one creates the next (ADR 0109). */
@Injectable()
export class DocumentsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly numbering: NumberingService,
    private readonly access: BranchAccessService,
    private readonly pricing: PricingService,
    private readonly bills: BillsService,
    private readonly purchases: PurchasesService,
  ) {}

  private async settingsRow(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await db.insert(salesSettings).values({}).onConflictDoNothing();
      const [row] = await db.select().from(salesSettings);
      return row;
    });
  }

  settings(tenant: TenantContext) {
    return this.settingsRow(tenant);
  }

  async updateSettings(tenant: TenantContext, dto: SalesSettingsDto) {
    await this.settingsRow(tenant);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(salesSettings)
        .set({ ...dto, updatedAt: new Date() })
        .where(eq(salesSettings.id, true)),
    );
    return this.settingsRow(tenant);
  }

  async list(tenant: TenantContext, kind: SalesDocumentKind, q: ListQueryDto) {
    const scope = await this.access.scope(tenant);
    const mine = scopeCondition(salesDocument.branchId, scope);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const page = await listAndCount(db, salesDocument, q, LIST, [
        eq(salesDocument.kind, kind),
        ...(mine ? [mine] : []),
      ]);
      return { ...page, rows: page.rows.map(documentToApi) };
    });
  }

  private async row(tenant: TenantContext, id: string) {
    const scope = await this.access.scope(tenant);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(salesDocument).where(eq(salesDocument.id, id)),
    );
    // Another branch's document does not exist for a restricted user.
    assertFound(
      row && inScope(scope, row.branchId) ? row : undefined,
      'Document',
    );
    return row;
  }

  async get(tenant: TenantContext, id: string) {
    return documentToApi(await this.row(tenant, id));
  }

  async create(
    tenant: TenantContext,
    dto: CreateDocumentDto,
    sourceId?: string,
  ) {
    await this.access.assertCanPost(tenant, dto.branchId);
    const values = await this.values(tenant, dto.kind, dto);
    const cfg = await this.settingsRow(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const { formatted } = await this.numbering.next(
          tx,
          `sales.${dto.kind}`,
          '',
          { prefix: cfg[PREFIX[dto.kind]], padding: cfg.codePadding },
        );
        const [row] = await tx
          .insert(salesDocument)
          .values({
            ...values,
            kind: dto.kind,
            number: formatted,
            sourceId,
            createdBy: tenant.userId,
          })
          .returning();
        return documentToApi(row);
      }),
    );
  }

  async update(tenant: TenantContext, id: string, dto: DocumentBodyDto) {
    const current = await this.row(tenant, id);
    await this.access.assertCanPost(tenant, dto.branchId);
    const values = await this.values(tenant, current.kind, dto);
    return this.open(tenant, id, { ...values, updatedAt: new Date() });
  }

  cancel(tenant: TenantContext, id: string) {
    return this.row(tenant, id).then(() =>
      this.open(tenant, id, { status: 'cancelled', updatedAt: new Date() }),
    );
  }

  /** Changes a document only while it is still open. */
  private async open(
    tenant: TenantContext,
    id: string,
    set: Partial<typeof salesDocument.$inferInsert>,
  ) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(salesDocument)
        .set(set)
        .where(and(eq(salesDocument.id, id), eq(salesDocument.status, 'open')))
        .returning(),
    );
    if (!row) throw new ConflictException('This document is no longer open');
    return documentToApi(row);
  }

  private async values(
    tenant: TenantContext,
    kind: SalesDocumentKind,
    dto: DocumentBodyDto,
  ) {
    const priced = await this.pricing.price(tenant, kind, dto);
    return {
      documentDate: dto.documentDate,
      validUntil: dto.validUntil ?? null,
      partyId: dto.partyId ?? null,
      branchId: dto.branchId ?? null,
      billDiscountMinor: BigInt(dto.billDiscountMinor ?? '0'),
      notes: dto.notes ?? null,
      ...priced,
    };
  }

  /**
   * Turns a document into the next one. A bill or purchase is created under a key made from the document, so a
   * retry or a second click finds the same one instead of posting twice.
   */
  async convert(tenant: TenantContext, id: string, dto: ConvertDto) {
    const doc = await this.row(tenant, id);
    if (!SALES_CONVERSIONS[doc.kind].includes(dto.to))
      throw new BadRequestException(
        `A ${doc.kind.replace('_', ' ')} cannot become a ${dto.to.replace('_', ' ')}`,
      );
    await this.claim(tenant, id, dto.to);
    try {
      const made = await this.make(tenant, doc, dto);
      await this.tenantDb.withTenantDb(tenant, (db) =>
        db
          .update(salesDocument)
          .set({
            status: 'converted',
            convertedToKind: dto.to,
            convertedToId: made.id,
            updatedAt: new Date(),
          })
          .where(eq(salesDocument.id, id)),
      );
      return { kind: dto.to, id: made.id, number: made.number };
    } catch (e) {
      await this.release(tenant, id);
      throw e;
    }
  }

  /** Takes the document for one target. A claim left without a result (a crash) can be taken again. */
  private async claim(tenant: TenantContext, id: string, to: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(salesDocument)
        .set({ status: 'converted', convertedToKind: to })
        .where(
          and(
            eq(salesDocument.id, id),
            or(
              eq(salesDocument.status, 'open'),
              and(
                eq(salesDocument.convertedToKind, to),
                isNull(salesDocument.convertedToId),
              ),
            ),
          ),
        )
        .returning({ id: salesDocument.id }),
    );
    if (!row) throw new ConflictException('This document is no longer open');
  }

  private release(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(salesDocument)
        .set({ status: 'open', convertedToKind: null })
        .where(
          and(eq(salesDocument.id, id), isNull(salesDocument.convertedToId)),
        ),
    );
  }

  private async make(
    tenant: TenantContext,
    doc: typeof salesDocument.$inferSelect,
    dto: ConvertDto,
  ): Promise<{ id: string; number: string }> {
    const lots = new Map((dto.lots ?? []).map((l) => [l.lineNo, l.lotId]));
    // The stored code goes as it is: null stays "no tax" and is never read as "the item's default".
    const lines = doc.lines.map((l, i) => ({
      itemId: l.itemId,
      quantity: l.quantity,
      unitPriceMinor: l.unitPriceMinor,
      discountMinor: l.discountMinor,
      taxCodeId: l.taxCodeId,
      lotId: lots.get(i + 1),
    }));
    const common = {
      partyId: doc.partyId ?? undefined,
      branchId: doc.branchId ?? undefined,
    };
    if (dto.to === 'bill')
      return this.bills.create(tenant, {
        ...common,
        billDate: dto.date,
        priceInclusive: doc.priceInclusive,
        billDiscountMinor: doc.billDiscountMinor.toString(),
        warehouseId: dto.warehouseId,
        seriesId: dto.seriesId,
        payments: dto.payments,
        lines,
        idempotencyKey: `sales:${doc.id}:bill`,
      });
    if (dto.to === 'purchase') {
      if (!dto.supplierBillNo)
        throw new BadRequestException("Enter the supplier's bill number");
      return this.purchases.create(tenant, {
        partyId: doc.partyId!,
        branchId: common.branchId,
        supplierBillNo: dto.supplierBillNo,
        purchaseDate: dto.date,
        idempotencyKey: `sales:${doc.id}:purchase`,
        lines: lines.map((l) => ({
          itemId: l.itemId,
          quantity: l.quantity,
          unitCostMinor: l.unitPriceMinor,
          discountMinor: l.discountMinor,
          taxCodeId: l.taxCodeId,
        })),
      });
    }
    return this.create(
      tenant,
      {
        ...common,
        kind: dto.to,
        documentDate: dto.date,
        priceInclusive: doc.priceInclusive,
        billDiscountMinor: doc.billDiscountMinor.toString(),
        notes: doc.notes ?? undefined,
        lines,
      },
      doc.id,
    );
  }

  /** Stored lines of one document, for printing. */
  lines(doc: { lines: unknown }) {
    return doc.lines as StoredLine[];
  }
}
