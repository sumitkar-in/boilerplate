import { RegisterClaimService } from './register-claim.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { asc, eq, inArray, sql } from 'drizzle-orm';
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
import type { CreateSalesReturnDto, ReturnLineDto } from './dto/returns.dto';
import { RetailRuleError, showQty } from './domain/retail';
import {
  creditedToAccount,
  restock,
  returnable,
  scaledOrNil,
} from './domain/returns';
import {
  retailBill,
  retailBillLine,
  retailBillPayment,
  retailPaymentMode,
  retailReturn,
  retailReturnPayment,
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
import { returnedMinor } from './returned';
import { LoyaltyService } from './loyalty.service';
import { RetailSettingsService } from './settings.service';

type Bill = typeof retailBill.$inferSelect;
type BillLine = typeof retailBillLine.$inferSelect;

/**
 * Sales return: some or all of a bill's items come back as a new document. One credit note (income and tax
 * reversed, money handed back or taken off the customer's account) and one stock document, in one transaction.
 */
@Injectable()
export class SalesReturnsService {
  constructor(
    private readonly register: RegisterClaimService,
    private readonly tenantDb: TenantDbService,
    private readonly settings: RetailSettingsService,
    private readonly accounting: AccountingSettingsService,
    private readonly posting: PostingService,
    private readonly taxes: TaxService,
    private readonly documents: TaxDocumentsService,
    private readonly stock: StockService,
    private readonly numbering: NumberingService,
    private readonly access: BranchAccessService,
    private readonly loyalty: LoyaltyService,
  ) {}

  /** What is left to return on a bill, and how much money can still be handed back. */
  async source(tenant: TenantContext, billId: string) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const { bill, lines, returned } = await this.load(db, billId);
      assertVisible(scope, bill.branchId, 'Bill');
      const facts = await this.stock.itemFacts(
        db,
        lines.map((l) => l.itemId),
      );
      const { paid, refunded } = await this.money(db, billId);
      return {
        id: bill.id,
        number: bill.number,
        date: bill.billDate,
        currency: bill.currency,
        hasParty: Boolean(bill.partyId),
        refundableMinor: (paid - refunded).toString(),
        lines: lines.map((l) => ({
          lineNo: l.lineNo,
          itemId: l.itemId,
          sku: facts.get(l.itemId)?.sku ?? '',
          item: facts.get(l.itemId)?.name ?? '',
          quantity: l.quantity,
          returnableQuantity: showQty(
            scaledOrNil(l.quantity) - (returned.get(l.lineNo) ?? 0n),
          ),
        })),
      };
    });
  }

  async preview(tenant: TenantContext, billId: string, lines: ReturnLineDto[]) {
    const scope = await this.access.scope(tenant);
    const tax = await this.taxLines(tenant, billId);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const source = await this.load(db, billId);
      assertVisible(scope, source.bill.branchId, 'Bill');
      const t = totalsOf(this.pick(source, tax, lines).map((p) => p.share));
      return {
        currency: source.bill.currency,
        subtotalMinor: t.subtotal.toString(),
        taxMinor: t.tax.toString(),
        totalMinor: t.total.toString(),
      };
    });
  }

  async create(
    tenant: TenantContext,
    billId: string,
    dto: CreateSalesReturnDto,
  ) {
    const tax = await this.taxLines(tenant, billId);
    const hash = hashOf({ billId, ...dto, idempotencyKey: undefined });
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx
          .select({ id: retailBill.id })
          .from(retailBill)
          .where(eq(retailBill.id, billId))
          .for('update');
        const prior = await replayOf(tx, dto.idempotencyKey, hash);
        if (prior) return prior;
        const source = await this.load(tx, billId);
        const { bill } = source;
        await this.access.assertCanPost(tenant, bill.branchId);
        if (dto.returnDate < bill.billDate)
          throw new BadRequestException('A return cannot be before the sale');
        const picked = this.pick(source, tax, dto.lines);
        const refunds = dto.refunds ?? [];
        const { paid, refunded } = await this.money(tx, billId);
        const { total } = totalsOf(picked.map((p) => p.share));
        const onAccount = this.rule(() =>
          creditedToAccount({
            total,
            refunds: refunds.map((r) => BigInt(r.amountMinor)),
            paid,
            refundedBefore: refunded,
            hasCustomer: Boolean(bill.partyId),
          }),
        );
        const registerSessionId = await this.register.claim(
          tx,
          tenant,
          bill.branchId,
          refunds.map((r) => r.modeId),
        );
        const cfg = await this.settings.read(tx);
        const id = randomUUID();
        const { formatted } = await this.numbering.next(
          tx,
          'retail.sales_return',
          '',
          { prefix: cfg.salesReturnPrefix, padding: cfg.codePadding },
        );
        const narration = `Sales return ${formatted} of ${bill.number}`;
        const ledgers = await this.refundLedgers(tx, refunds);
        const taxBack = byLedger(picked.map((p) => p.share));
        const original = await this.posting.linesWithin(tx, bill.voucherId);
        const salesLedger = original.find(
          (l) =>
            l.creditMinor > 0n && !tax.some((r) => r.ledgerId === l.ledgerId),
        );
        if (!salesLedger)
          throw new ConflictException('The sale posted no income to reverse');
        const taxLines = picked.flatMap((p, i) =>
          p.share.taxRows.map((r) => ({ ...r, itemNo: i + 1 })),
        );
        // A return of free items is worth nothing: the goods come back and no voucher is posted.
        const voucher =
          total === 0n
            ? null
            : await this.posting.postWithin(tx, {
                voucherTypeId: await this.accounting.voucherTypeIdOfKind(
                  tx,
                  'credit_note',
                ),
                voucherDate: dto.returnDate,
                currency: bill.currency,
                narration,
                branchId: bill.branchId ?? undefined,
                idempotencyKey: `${dto.idempotencyKey}:voucher`,
                source: { type: 'retail_return', id },
                actorId: tenant.userId,
                taxLines,
                taxDocument: await this.documents.describe(tenant, {
                  kind: 'sales_return',
                  documentNo: formatted,
                  date: dto.returnDate,
                  partyId: bill.partyId ?? undefined,
                  branchId: bill.branchId ?? undefined,
                  originalVoucherId: bill.voucherId,
                  taxLines,
                  items: picked.map((p) => ({
                    taxCodeId: p.line.taxCodeId ?? undefined,
                    hsnCode: p.line.hsnCode,
                    unitCode: p.line.unitCode,
                    quantity: p.quantity,
                    taxableMinor: p.share.net,
                  })),
                }),
                lines: [
                  ...picked.map((p) => ({
                    ledgerId: salesLedger.ledgerId,
                    side: 'debit' as const,
                    minor: p.share.net,
                    narration,
                  })),
                  ...taxBack.map((t) => ({
                    ...t,
                    side: 'debit' as const,
                    narration: 'Tax',
                  })),
                  ...refunds.map((r) => ({
                    ledgerId: ledgers.get(r.modeId)!,
                    side: 'credit' as const,
                    minor: BigInt(r.amountMinor),
                    narration,
                  })),
                  ...(onAccount > 0n
                    ? [
                        {
                          ledgerId: await this.accounting.receivableLedgerId(
                            tx,
                            bill.partyId!,
                          ),
                          side: 'credit' as const,
                          minor: onAccount,
                          narration,
                        },
                      ]
                    : []),
                ].filter((l) => l.minor > 0n),
              });
        const stockDocumentId = await this.backToStock(
          tenant,
          tx,
          source,
          picked,
          {
            date: dto.returnDate,
            narration,
            key: `${dto.idempotencyKey}:stock`,
          },
        );
        const before = (await returnedMinor(tx, [billId])).get(billId) ?? 0n;
        const row = await insertReturn(
          tx,
          {
            id,
            kind: 'sale',
            number: formatted,
            sourceId: billId,
            sourceNumber: bill.number,
            returnDate: dto.returnDate,
            partyId: bill.partyId,
            currency: bill.currency,
            reason: dto.reason,
            voucherId: voucher?.voucher.id,
            stockDocumentId,
            idempotencyKey: dto.idempotencyKey,
            requestHash: hash,
            createdBy: tenant.userId,
            registerSessionId,
          },
          picked.map((p) => ({
            sourceLineNo: p.line.lineNo,
            itemId: p.line.itemId,
            lotId: p.line.lotId,
            quantity: p.quantity,
            share: p.share,
          })),
        );
        await this.loyalty.takeBack(tx, cfg, {
          billId,
          refId: id,
          date: dto.returnDate,
          billMinor: bill.totalMinor,
          returnedBefore: before,
          returnedNow: total,
        });
        if (refunds.length > 0)
          await tx.insert(retailReturnPayment).values(
            refunds.map((r) => ({
              returnId: id,
              modeId: r.modeId,
              amountMinor: BigInt(r.amountMinor),
              reference: r.reference,
            })),
          );
        return row;
      }),
    );
  }

  private rule<T>(fn: () => T): T {
    try {
      return fn();
    } catch (e) {
      if (e instanceof RetailRuleError)
        throw new BadRequestException(e.message);
      throw e;
    }
  }

  private async taxLines(tenant: TenantContext, billId: string) {
    const bill = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select({ voucherId: retailBill.voucherId })
        .from(retailBill)
        .where(eq(retailBill.id, billId));
      return assertFound(row, 'Bill');
    });
    return (await this.taxes.linesOf(tenant, bill.voucherId)) as StoredTaxRow[];
  }

  private async load(db: NodePgDatabase, billId: string) {
    const [bill] = await db
      .select()
      .from(retailBill)
      .where(eq(retailBill.id, billId));
    assertFound(bill, 'Bill');
    if (bill.status === 'returned')
      throw new ConflictException('This bill was already returned');
    const lines = await db
      .select()
      .from(retailBillLine)
      .where(eq(retailBillLine.billId, billId))
      .orderBy(asc(retailBillLine.lineNo));
    return {
      bill,
      lines,
      returned: await returnedQuantities(db, billId),
    };
  }

  private pick(
    source: { lines: BillLine[]; returned: Map<number, bigint> },
    tax: StoredTaxRow[],
    wanted: ReturnLineDto[],
  ) {
    if (new Set(wanted.map((w) => w.lineNo)).size !== wanted.length)
      throw new BadRequestException('A line appears twice');
    return wanted.map((w) => {
      const line = source.lines.find((l) => l.lineNo === w.lineNo);
      if (!line) throw new NotFoundException('A line is not on this bill');
      const before = source.returned.get(line.lineNo) ?? 0n;
      const now = this.rule(() =>
        returnable(line.quantity, before, w.quantity),
      );
      const of = scaledOrNil(line.quantity);
      return {
        line,
        before,
        now,
        quantity: showQty(now),
        share: lineShare(line, tax, before, now, of),
      };
    });
  }

  private async money(db: NodePgDatabase, billId: string) {
    const [paid] = await db
      .select({
        total: sql<string>`coalesce(sum(${retailBillPayment.amountMinor}), 0)::text`,
      })
      .from(retailBillPayment)
      .where(eq(retailBillPayment.billId, billId));
    const [refunded] = await db
      .select({
        total: sql<string>`coalesce(sum(${retailReturnPayment.amountMinor}), 0)::text`,
      })
      .from(retailReturnPayment)
      .innerJoin(
        retailReturn,
        eq(retailReturn.id, retailReturnPayment.returnId),
      )
      .where(eq(retailReturn.sourceId, billId));
    return { paid: BigInt(paid.total), refunded: BigInt(refunded.total) };
  }

  private async refundLedgers(
    tx: NodePgDatabase,
    refunds: Array<{ modeId: string }>,
  ) {
    const modes = refunds.length
      ? await tx
          .select()
          .from(retailPaymentMode)
          .where(
            inArray(
              retailPaymentMode.id,
              refunds.map((r) => r.modeId),
            ),
          )
      : [];
    const out = new Map(
      modes.filter((m) => m.isActive).map((m) => [m.id, m.ledgerId]),
    );
    if (refunds.some((r) => !out.has(r.modeId)))
      throw new BadRequestException('Choose an active payment mode to refund');
    return out;
  }

  /** Puts back what had left stock, at the cost it left at. Goods billed without stock move nothing. */
  private async backToStock(
    tenant: TenantContext,
    tx: NodePgDatabase,
    source: { bill: Bill; lines: BillLine[] },
    picked: Array<{ line: BillLine; before: bigint; now: bigint }>,
    doc: { date: string; narration: string; key: string },
  ): Promise<string | undefined> {
    const { bill, lines } = source;
    if (!bill.stockDocumentId) return undefined;
    const issued = await this.stock.issuedOf(tx, bill.stockDocumentId);
    // The same item can be on several lines: what was issued is shared out in line order.
    const left = new Map(
      [...issued].map(([k, v]) => [k, scaledOrNil(v.quantity)]),
    );
    const perLine = new Map<number, bigint>();
    for (const l of lines) {
      const key = `${l.itemId}:${l.lotId ?? ''}`;
      const have = left.get(key) ?? 0n;
      const qty = scaledOrNil(l.quantity);
      const took = have < qty ? have : qty;
      perLine.set(l.lineNo, took);
      left.set(key, have - took);
    }
    const moves = picked.flatMap((p) => {
      const qty = restock(perLine.get(p.line.lineNo) ?? 0n, p.before, p.now);
      if (qty === 0n) return [];
      return [
        {
          itemId: p.line.itemId,
          warehouseId: bill.warehouseId,
          quantity: showQty(qty),
          unitCostMinor: issued.get(`${p.line.itemId}:${p.line.lotId ?? ''}`)!
            .unitCostMinor,
          lotId: p.line.lotId ?? undefined,
        },
      ];
    });
    if (moves.length === 0) return undefined;
    const posted = await this.stock.postWithin(tenant, tx, 'sales_return', {
      documentDate: doc.date,
      currency: bill.currency,
      narration: doc.narration,
      idempotencyKey: doc.key,
      lines: moves,
    });
    return posted.id;
  }
}
