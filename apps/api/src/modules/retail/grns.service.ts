import type { BranchListQueryDto } from './dto/list.dto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { asc, eq, inArray } from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { NumberingService } from '../../core/numbering';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { StockService } from '../inventory';
import type { CreateGrnDto } from './dto/retail.dto';
import {
  purchaseStatus,
  receive,
  RetailRuleError,
  scaleQty,
  showQty,
} from './domain/retail';
import {
  retailGrn,
  retailGrnLine,
  retailPurchase,
  retailPurchaseLine,
} from './entities/retail';
import { BranchAccessService } from '../../core/org';
import { assertVisible, inBranches } from './branch';
import { RetailSettingsService } from './settings.service';

const hashOf = (v: unknown) =>
  createHash('sha256').update(JSON.stringify(v)).digest('hex');

const LIST: ListQueryConfig = {
  fields: {
    number: retailGrn.number,
    receiptDate: retailGrn.receiptDate,
    purchaseId: retailGrn.purchaseId,
    createdAt: retailGrn.createdAt,
  },
  searchFields: ['number'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

/** Cost of one unit of a purchase line: its amount over its quantity, rounded half up to a minor unit. */
export function unitCostOf(amountMinor: bigint, ordered: string): bigint {
  const q = scaleQty(ordered);
  const unit = 10n ** 4n;
  return (amountMinor * unit * 2n + q) / (q * 2n);
}

/** Goods received note: brings purchased goods into stock at the purchase cost, which clears the GRNI ledger. */
/** The lots of a line must add up to the quantity received on it. */
function assertLotsAddUp(quantity: string, lots: Array<{ quantity: string }>) {
  try {
    const sum = lots.reduce((s, l) => s + scaleQty(l.quantity), 0n);
    if (sum !== scaleQty(quantity))
      throw new BadRequestException(
        'The lots must add up to the quantity received on the line',
      );
  } catch (e) {
    if (e instanceof RetailRuleError) throw new BadRequestException(e.message);
    throw e;
  }
}

@Injectable()
export class GrnsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: RetailSettingsService,
    private readonly stock: StockService,
    private readonly numbering: NumberingService,
    private readonly access: BranchAccessService,
  ) {}

  create(tenant: TenantContext, purchaseId: string, dto: CreateGrnDto) {
    const hash = hashOf({ purchaseId, ...dto, idempotencyKey: undefined });
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [prior] = await tx
          .select()
          .from(retailGrn)
          .where(eq(retailGrn.idempotencyKey, dto.idempotencyKey));
        if (prior) {
          if (prior.requestHash !== hash)
            throw new ConflictException(
              'This idempotency key was used for a different receipt',
            );
          return { ...prior, replayed: true };
        }
        const [purchase] = await tx
          .select()
          .from(retailPurchase)
          .where(eq(retailPurchase.id, purchaseId))
          .for('update');
        assertFound(purchase, 'Purchase');
        await this.access.assertCanPost(tenant, purchase.branchId);
        const lines = await tx
          .select()
          .from(retailPurchaseLine)
          .where(eq(retailPurchaseLine.purchaseId, purchaseId))
          .orderBy(asc(retailPurchaseLine.lineNo));
        const byId = new Map(lines.map((l) => [l.id, l]));
        const now = new Map<string, string>();
        for (const l of dto.lines) {
          if (!byId.has(l.purchaseLineId))
            throw new NotFoundException('A line is not on this purchase');
          if (now.has(l.purchaseLineId))
            throw new BadRequestException('A line appears twice');
          now.set(l.purchaseLineId, l.quantity);
        }
        const received = new Map<string, string>();
        try {
          for (const [lineId, qty] of now) {
            const line = byId.get(lineId)!;
            received.set(
              lineId,
              receive(line.quantity, line.receivedQuantity, qty),
            );
          }
        } catch (e) {
          if (e instanceof RetailRuleError)
            throw new ConflictException(e.message);
          throw e;
        }
        const cfg = await this.settings.read(tx);
        const issued = await this.numbering.next(tx, 'retail.grn', '', {
          prefix: cfg.grnPrefix,
          padding: cfg.codePadding,
        });
        const grnId = randomUUID();
        await this.stock.assertSameCompany(
          tx,
          dto.warehouseId,
          purchase.branchId,
        );
        const doc = await this.stock.postWithin(tenant, tx, 'receipt', {
          documentDate: dto.receiptDate,
          currency: purchase.currency,
          narration: `GRN ${issued.formatted} for ${purchase.number}`,
          idempotencyKey: `${dto.idempotencyKey}:stock`,
          // A line with lots becomes one stock line per lot, at the line's unit cost.
          lines: dto.lines.flatMap((l) => {
            const line = byId.get(l.purchaseLineId)!;
            const unitCostMinor = unitCostOf(
              line.amountMinor,
              line.quantity,
            ).toString();
            const base = {
              itemId: line.itemId,
              warehouseId: dto.warehouseId,
              unitCostMinor,
            };
            if (!l.lots?.length)
              return [{ ...base, quantity: showQty(scaleQty(l.quantity)) }];
            assertLotsAddUp(l.quantity, l.lots);
            return l.lots.map(({ quantity, ...lot }) => ({
              ...base,
              quantity: showQty(scaleQty(quantity)),
              lot,
            }));
          }),
        });
        const [row] = await tx
          .insert(retailGrn)
          .values({
            id: grnId,
            number: issued.formatted,
            purchaseId,
            warehouseId: dto.warehouseId,
            receiptDate: dto.receiptDate,
            stockDocumentId: doc.id,
            idempotencyKey: dto.idempotencyKey,
            requestHash: hash,
            createdBy: tenant.userId,
          })
          .returning();
        await tx.insert(retailGrnLine).values(
          dto.lines.map((l) => ({
            grnId,
            purchaseLineId: l.purchaseLineId,
            itemId: byId.get(l.purchaseLineId)!.itemId,
            quantity: l.quantity,
          })),
        );
        for (const [lineId, total] of received)
          await tx
            .update(retailPurchaseLine)
            .set({ receivedQuantity: total })
            .where(eq(retailPurchaseLine.id, lineId));
        const status = purchaseStatus(
          lines.map((l) => ({
            ordered: l.quantity,
            received: received.get(l.id) ?? l.receivedQuantity,
          })),
        );
        await tx
          .update(retailPurchase)
          .set({ status, updatedAt: new Date() })
          .where(eq(retailPurchase.id, purchaseId));
        return { ...row, replayed: false };
      }),
    );
  }

  async list(tenant: TenantContext, q: BranchListQueryDto) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      // A GRN has no branch of its own: it is its purchase's.
      const conditions = [
        ...inBranches(retailPurchase.branchId, scope),
        ...(q.branchId
          ? inBranches(retailPurchase.branchId, [q.branchId])
          : []),
      ].map((c) =>
        inArray(
          retailGrn.purchaseId,
          db.select({ id: retailPurchase.id }).from(retailPurchase).where(c),
        ),
      );
      const page = await listAndCount(db, retailGrn, q, LIST, conditions);
      const ids = [...new Set(page.rows.map((g) => g.purchaseId))];
      const purchases = ids.length
        ? await db
            .select({
              id: retailPurchase.id,
              number: retailPurchase.number,
              branchId: retailPurchase.branchId,
            })
            .from(retailPurchase)
            .where(inArray(retailPurchase.id, ids))
        : [];
      const of = new Map(purchases.map((p) => [p.id, p]));
      return {
        ...page,
        rows: page.rows.map((g) => ({
          ...g,
          purchaseNumber: of.get(g.purchaseId)?.number ?? '',
          branchId: of.get(g.purchaseId)?.branchId ?? null,
        })),
      };
    });
  }

  /** One GRN with what it received and the purchase it belongs to. */
  async get(tenant: TenantContext, id: string) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [grn] = await db
        .select()
        .from(retailGrn)
        .where(eq(retailGrn.id, id));
      assertFound(grn, 'GRN');
      const [purchase] = await db
        .select()
        .from(retailPurchase)
        .where(eq(retailPurchase.id, grn.purchaseId));
      assertVisible(scope, purchase?.branchId ?? null, 'GRN');
      const lines = await db
        .select()
        .from(retailGrnLine)
        .where(eq(retailGrnLine.grnId, id));
      const facts = await this.stock.itemFacts(
        db,
        lines.map((l) => l.itemId),
      );
      return {
        ...grn,
        branchId: purchase?.branchId ?? null,
        purchaseNumber: purchase?.number ?? '',
        supplierBillNo: purchase?.supplierBillNo ?? '',
        lines: lines.map((l) => ({
          itemId: l.itemId,
          sku: facts.get(l.itemId)?.sku ?? '',
          item: facts.get(l.itemId)?.name ?? '',
          quantity: l.quantity,
        })),
      };
    });
  }
}
