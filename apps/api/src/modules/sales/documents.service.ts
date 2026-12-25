import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ApprovalsService } from '../../core/approvals';
import { needsApproval, RetailSettingsService } from '../retail';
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

type DocumentRow = typeof salesDocument.$inferSelect;
const SUBJECT = 'sales.document';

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
    private readonly approvals: ApprovalsService,
    private readonly retail: RetailSettingsService,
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
      return {
        ...page,
        rows: await this.withApproval(db, page.rows),
      };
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
    const row = await this.row(tenant, id);
    return this.tenantDb.withTenantDb(
      tenant,
      async (db) => (await this.withApproval(db, [row]))[0],
    );
  }

  /** `needed`, `pending`, `approved`, `rejected` or nothing, beside each document. */
  private async withApproval(db: NodePgDatabase, rows: DocumentRow[]) {
    const { approvalAboveMinor } = await this.retail.read(db);
    const status = await this.approvals.statuses(
      db,
      rows.flatMap((r) => r.approvalRequestId ?? []),
    );
    return rows.map((r) => ({
      ...documentToApi(r),
      approval:
        status.get(r.approvalRequestId ?? '') ??
        (r.kind !== 'purchase_order' &&
        needsApproval(r.totalMinor, approvalAboveMinor)
          ? 'needed'
          : null),
    }));
  }

  /** Sends an open document to whoever the approval chain names; admins may always decide it. */
  async submit(tenant: TenantContext, id: string) {
    const found = await this.row(tenant, id);
    if (found.kind === 'purchase_order')
      throw new BadRequestException('A purchase order raises no invoice');
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [doc] = await tx
          .select()
          .from(salesDocument)
          .where(eq(salesDocument.id, id))
          .for('update');
        if (doc.status !== 'open')
          throw new ConflictException('This document is no longer open');
        const at = doc.approvalRequestId;
        const status = at
          ? (await this.approvals.statuses(tx, [at])).get(at)
          : undefined;
        if (status === 'pending' || status === 'approved')
          throw new ConflictException(`This document is already ${status}`);
        const request = await this.approvals.submit(tx, tenant, {
          subject: SUBJECT,
          subjectId: id,
          title: `Invoice approval: ${doc.number}`,
          context: { totalMinor: Number(doc.totalMinor) },
          overridePermission: 'retail:bills:approve',
        });
        await tx
          .update(salesDocument)
          .set({ approvalRequestId: request.id, updatedAt: new Date() })
          .where(eq(salesDocument.id, id));
      }),
    );
    return this.get(tenant, id);
  }

  private async approved(tenant: TenantContext, requestId: string | null) {
    if (!requestId) return false;
    const status = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.approvals.statuses(db, [requestId]),
    );
    return status.get(requestId) === 'approved';
  }

  async create(
    tenant: TenantContext,
    dto: CreateDocumentDto,
    sourceId?: string,
    approvalRequestId?: string | null,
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
            approvalRequestId,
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
    // What was approved is no longer what the document says.
    const saved = await this.open(tenant, id, {
      ...values,
      approvalRequestId: null,
      updatedAt: new Date(),
    });
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction((tx) => this.approvals.withdraw(tx, tenant, SUBJECT, id)),
    );
    return saved;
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
      // Read again now that the claim stops edits, so the approval matches what is billed.
      const made = await this.make(tenant, await this.row(tenant, id), dto);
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
      return this.bills.create(
        tenant,
        {
          ...common,
          billDate: dto.date,
          priceInclusive: doc.priceInclusive,
          billDiscountMinor: doc.billDiscountMinor.toString(),
          warehouseId: dto.warehouseId,
          seriesId: dto.seriesId,
          payments: dto.payments,
          lines,
          idempotencyKey: `sales:${doc.id}:bill`,
        },
        false,
        await this.approved(tenant, doc.approvalRequestId),
      );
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
      doc.approvalRequestId,
    );
  }

  /** Stored lines of one document, for printing. */
  lines(doc: { lines: unknown }) {
    return doc.lines as StoredLine[];
  }
}
