import { docFacts } from './doc-facts';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { asc, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { NumberingService } from '../../core/numbering';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  AccountingSettingsService,
  PostingService,
  TaxService,
  TaxDocumentsService,
} from '../accounting';
import { StockService } from '../inventory';
import type { CreatePurchaseReturnDto, ReturnLineDto } from './dto/returns.dto';
import { RetailRuleError, scaleQty, showQty } from './domain/retail';
import { returnable, scaledOrNil } from './domain/returns';
import {
  retailGrn,
  retailPurchase,
  retailPurchaseLine,
} from './entities/retail';
import {
  byLedger,
  lineShare,
  totalsOf,
  type StoredTaxRow,
} from './return-math';
import {
  hashOf,
  insertReturn,
  replayOf,
  returnedQuantities,
} from './return-store';
import { BranchAccessService } from '../../core/org';
import { assertVisible } from './branch';
import { RetailSettingsService } from './settings.service';

type Line = typeof retailPurchaseLine.$inferSelect;

/**
 * Purchase return: received goods go back to the supplier as a new document. One debit note (supplier payable
 * against stock received not billed and input tax) and one stock document, in one transaction (ADR 0101).
 */
@Injectable()
export class PurchaseReturnsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: RetailSettingsService,
    private readonly accounting: AccountingSettingsService,
    private readonly posting: PostingService,
    private readonly taxes: TaxService,
    private readonly documents: TaxDocumentsService,
    private readonly stock: StockService,
    private readonly numbering: NumberingService,
    private readonly access: BranchAccessService,
  ) {}

  /** What was received and not yet sent back. */
  async source(tenant: TenantContext, purchaseId: string) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const { purchase, lines, returned } = await this.load(db, purchaseId);
      assertVisible(scope, purchase.branchId, 'Purchase');
      const facts = await this.stock.itemFacts(
        db,
        lines.map((l) => l.itemId),
      );
      const [grn] = await db
        .select({ warehouseId: retailGrn.warehouseId })
        .from(retailGrn)
        .where(eq(retailGrn.purchaseId, purchaseId))
        .orderBy(desc(retailGrn.createdAt))
        .limit(1);
      return {
        id: purchase.id,
        number: purchase.number,
        date: purchase.purchaseDate,
        currency: purchase.currency,
        warehouseId: grn?.warehouseId ?? null,
        lines: lines.map((l) => {
          const left =
            scaledOrNil(l.receivedQuantity) - (returned.get(l.lineNo) ?? 0n);
          return {
            lineNo: l.lineNo,
            itemId: l.itemId,
            sku: facts.get(l.itemId)?.sku ?? '',
            item: facts.get(l.itemId)?.name ?? '',
            tracking: facts.get(l.itemId)?.tracking ?? 'none',
            quantity: l.receivedQuantity,
            returnableQuantity: showQty(left),
          };
        }),
      };
    });
  }

  async preview(tenant: TenantContext, id: string, lines: ReturnLineDto[]) {
    const scope = await this.access.scope(tenant);
    const tax = await this.taxLines(tenant, id);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const source = await this.load(db, id);
      assertVisible(scope, source.purchase.branchId, 'Purchase');
      const t = totalsOf(this.pick(source, tax, lines).map((p) => p.share));
      return {
        currency: source.purchase.currency,
        subtotalMinor: t.subtotal.toString(),
        taxMinor: t.tax.toString(),
        totalMinor: t.total.toString(),
      };
    });
  }

  async create(
    tenant: TenantContext,
    purchaseId: string,
    dto: CreatePurchaseReturnDto,
  ) {
    const tax = await this.taxLines(tenant, purchaseId);
    const hash = hashOf({ purchaseId, ...dto, idempotencyKey: undefined });
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx
          .select({ id: retailPurchase.id })
          .from(retailPurchase)
          .where(eq(retailPurchase.id, purchaseId))
          .for('update');
        const prior = await replayOf(tx, dto.idempotencyKey, hash);
        if (prior) return prior;
        const source = await this.load(tx, purchaseId);
        const { purchase } = source;
        await this.access.assertCanPost(tenant, purchase.branchId);
        if (dto.returnDate < purchase.purchaseDate)
          throw new BadRequestException(
            'A return cannot be before the purchase',
          );
        const picked = this.pick(source, tax, dto.lines);
        const shares = picked.map((p) => p.share);
        const { total } = totalsOf(shares);
        const cfg = await this.settings.read(tx);
        const id = randomUUID();
        const { formatted } = await this.numbering.next(
          tx,
          'retail.purchase_return',
          '',
          { prefix: cfg.purchaseReturnPrefix, padding: cfg.codePadding },
        );
        const narration = `Purchase return ${formatted} of ${purchase.number}`;
        await this.stock.assertSameCompany(
          tx,
          dto.warehouseId,
          purchase.branchId,
        );
        const out = await this.stock.postWithin(tenant, tx, 'purchase_return', {
          documentDate: dto.returnDate,
          currency: purchase.currency,
          narration,
          idempotencyKey: `${dto.idempotencyKey}:stock`,
          lines: picked.map((p) => ({
            itemId: p.line.itemId,
            warehouseId: dto.warehouseId,
            quantity: p.quantity,
            lotId: p.lotId,
          })),
        });
        // Stock leaves at today's cost, the supplier is debited at the purchase cost.
        const cost = await this.stock.issuedValue(tx, out.id);
        const net = shares.reduce((s, x) => s + x.net, 0n);
        const variance = cfg.purchaseVarianceLedgerId ? net - cost : 0n;
        // The original bill: one credit to the supplier, debits to stock received not billed and input tax.
        const original = await this.posting.linesWithin(tx, purchase.voucherId);
        const supplier = original.find((l) => l.creditMinor > 0n);
        const clearing = original.find(
          (l) =>
            l.debitMinor > 0n && !tax.some((r) => r.ledgerId === l.ledgerId),
        );
        if (!supplier || !clearing)
          throw new ConflictException('The purchase posted nothing to reverse');
        const taxLines = shares.flatMap((s, i) =>
          s.taxRows.map((r) => ({ ...r, itemNo: i + 1 })),
        );
        const itemFacts = await docFacts(
          tx,
          this.stock,
          this.taxes,
          picked.map((p) => p.line.itemId),
        );
        // Free goods are worth nothing to the supplier, but their stock value still has to leave
        // the clearing ledger when there is a variance ledger to take it.
        const voucher =
          total === 0n && variance === 0n
            ? null
            : await this.posting.postWithin(tx, {
                voucherTypeId: await this.accounting.voucherTypeIdOfKind(
                  tx,
                  'debit_note',
                ),
                voucherDate: dto.returnDate,
                currency: purchase.currency,
                narration,
                branchId: purchase.branchId ?? undefined,
                idempotencyKey: `${dto.idempotencyKey}:voucher`,
                source: { type: 'retail_return', id },
                actorId: tenant.userId,
                taxLines,
                taxDocument: await this.documents.describe(tenant, {
                  kind: 'purchase_return',
                  documentNo: formatted,
                  date: dto.returnDate,
                  partyId: purchase.partyId,
                  branchId: purchase.branchId ?? undefined,
                  originalVoucherId: purchase.voucherId,
                  taxLines,
                  items: picked.map((p) => ({
                    taxCodeId: p.share.taxRows[0]?.taxCodeId,
                    ...itemFacts.get(p.line.itemId),
                    quantity: p.quantity,
                    taxableMinor: p.share.net,
                  })),
                }),
                lines: [
                  {
                    ledgerId: supplier.ledgerId,
                    side: 'debit' as const,
                    minor: total,
                    narration,
                  },
                  // With a variance ledger the clearing ledger gets the stock value, so nothing is left in it.
                  ...(variance === 0n
                    ? shares.map((s) => ({
                        ledgerId: clearing.ledgerId,
                        side: 'credit' as const,
                        minor: s.net,
                        narration,
                      }))
                    : [
                        {
                          ledgerId: clearing.ledgerId,
                          side: 'credit' as const,
                          minor: cost,
                          narration,
                        },
                        {
                          ledgerId: cfg.purchaseVarianceLedgerId!,
                          side:
                            variance > 0n
                              ? ('credit' as const)
                              : ('debit' as const),
                          minor: variance > 0n ? variance : -variance,
                          narration,
                        },
                      ]),
                  ...byLedger(shares).map((t) => ({
                    ...t,
                    side: 'credit' as const,
                    narration: 'Tax',
                  })),
                ].filter((l) => l.minor > 0n),
              });
        return insertReturn(
          tx,
          {
            id,
            kind: 'purchase',
            number: formatted,
            sourceId: purchaseId,
            sourceNumber: purchase.number,
            returnDate: dto.returnDate,
            partyId: purchase.partyId,
            currency: purchase.currency,
            reason: dto.reason,
            voucherId: voucher?.voucher.id,
            stockDocumentId: out.id,
            idempotencyKey: dto.idempotencyKey,
            requestHash: hash,
            createdBy: tenant.userId,
          },
          picked.map((p) => ({
            sourceLineNo: p.line.lineNo,
            itemId: p.line.itemId,
            lotId: p.lotId,
            quantity: p.quantity,
            share: p.share,
          })),
        );
      }),
    );
  }

  private async taxLines(tenant: TenantContext, purchaseId: string) {
    const purchase = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select({ voucherId: retailPurchase.voucherId })
        .from(retailPurchase)
        .where(eq(retailPurchase.id, purchaseId));
      return assertFound(row, 'Purchase');
    });
    return (await this.taxes.linesOf(
      tenant,
      purchase.voucherId,
    )) as StoredTaxRow[];
  }

  private async load(db: NodePgDatabase, purchaseId: string) {
    const [purchase] = await db
      .select()
      .from(retailPurchase)
      .where(eq(retailPurchase.id, purchaseId));
    assertFound(purchase, 'Purchase');
    const lines = await db
      .select()
      .from(retailPurchaseLine)
      .where(eq(retailPurchaseLine.purchaseId, purchaseId))
      .orderBy(asc(retailPurchaseLine.lineNo));
    return {
      purchase,
      lines,
      returned: await returnedQuantities(db, purchaseId),
    };
  }

  /** A line may be named once per lot; its quantities together cannot exceed what is left to return. */
  private pick(
    source: { lines: Line[]; returned: Map<number, bigint> },
    tax: StoredTaxRow[],
    wanted: ReturnLineDto[],
  ) {
    const returned = new Map(source.returned);
    return wanted.map((w) => {
      const line = source.lines.find((l) => l.lineNo === w.lineNo);
      if (!line) throw new NotFoundException('A line is not on this purchase');
      const before = returned.get(line.lineNo) ?? 0n;
      let now: bigint;
      try {
        now = returnable(line.receivedQuantity, before, w.quantity);
      } catch (e) {
        if (e instanceof RetailRuleError)
          throw new BadRequestException(e.message);
        throw e;
      }
      returned.set(line.lineNo, before + now);
      return {
        line,
        lotId: w.lotId,
        quantity: showQty(now),
        // Shares are of what was bought, so returning everything ordered returns exactly what was billed.
        share: lineShare(line, tax, before, now, scaleQty(line.quantity)),
      };
    });
  }
}
