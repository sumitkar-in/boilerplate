import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { asc, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { currency, type RoundingMode } from '../../core/money';
import { NumberingService } from '../../core/numbering';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  AccountingSettingsService,
  PostingService,
  TaxService,
} from '../accounting';
import { InventoryPort, StockService } from '../inventory';
import type {
  BillLineDto,
  CreateBillDto,
  BillPreviewDto,
  ReturnBillDto,
} from './dto/retail.dto';
import {
  assertPaid,
  billTotal,
  discounted,
  lineAmount,
  onHandQty,
  RetailRuleError,
  showQty,
  splitByStock,
} from './domain/retail';
import {
  retailBill,
  retailBillLine,
  retailBillPayment,
  retailPaymentMode,
} from './entities/retail';
import { returnedMinor } from './returned';
import { RetailSettingsService } from './settings.service';

const hashOf = (v: unknown) =>
  createHash('sha256').update(JSON.stringify(v)).digest('hex');

const LIST: ListQueryConfig = {
  fields: {
    number: retailBill.number,
    billDate: retailBill.billDate,
    status: retailBill.status,
    totalMinor: retailBill.totalMinor,
    createdAt: retailBill.createdAt,
  },
  searchFields: ['number'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

const toApi = (b: typeof retailBill.$inferSelect) => ({
  ...b,
  subtotalMinor: b.subtotalMinor.toString(),
  taxMinor: b.taxMinor.toString(),
  totalMinor: b.totalMinor.toString(),
});

/** A counter bill: one sale journal and one stock issue, committed together or not at all (ADR 0101). */
@Injectable()
export class BillsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: RetailSettingsService,
    private readonly accounting: AccountingSettingsService,
    private readonly posting: PostingService,
    private readonly taxes: TaxService,
    private readonly stock: StockService,
    private readonly inventoryPort: InventoryPort,
    private readonly numbering: NumberingService,
  ) {}

  /** The amounts and tax of a draft bill, without posting; the counter shows this as the cart changes. */
  async preview(tenant: TenantContext, dto: BillPreviewDto) {
    const calc = await this.calculate(tenant, dto);
    return {
      currency: calc.currency,
      lines: calc.amounts.map((a, i) => ({
        lineNo: i + 1,
        amountMinor: a.toString(),
        netMinor: calc.net[i].toString(),
      })),
      subtotalMinor: calc.subtotal.toString(),
      taxMinor: calc.tax.toString(),
      totalMinor: calc.total.toString(),
      tax: calc.taxLedger.map((t) => ({
        ledgerId: t.ledgerId,
        minor: t.minor.toString(),
      })),
      taxLines: (calc.taxLines ?? []).map((tl) => ({
        itemNo: tl.itemNo,
        component: tl.component,
        label: tl.label,
        rateBp: tl.rateBp,
        baseMinor: tl.baseMinor.toString(),
        amountMinor: tl.amountMinor.toString(),
      })),
    };
  }

  async create(tenant: TenantContext, dto: CreateBillDto) {
    const hash = hashOf({ ...dto, idempotencyKey: undefined });
    const calc = await this.calculate(tenant, dto);
    const total = billTotal({
      itemMinor: calc.net,
      taxMinor: calc.taxLedger.map((t) => t.minor),
    });
    const payments = dto.payments ?? [];
    try {
      assertPaid(
        total,
        payments.map((p) => BigInt(p.amountMinor)),
        Boolean(dto.partyId),
      );
    } catch (e) {
      if (e instanceof RetailRuleError)
        throw new BadRequestException(e.message);
      throw e;
    }
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction((tx) => this.createWithin(tenant, tx, dto, hash, calc)),
    );
    return result;
  }

  private async createWithin(
    tenant: TenantContext,
    tx: NodePgDatabase,
    dto: CreateBillDto,
    hash: string,
    calc: Calc,
  ) {
    const [prior] = await tx
      .select()
      .from(retailBill)
      .where(eq(retailBill.idempotencyKey, dto.idempotencyKey));
    if (prior) {
      if (prior.requestHash !== hash)
        throw new ConflictException(
          'This idempotency key was used for a different bill',
        );
      return { ...toApi(prior), replayed: true };
    }
    const cfg = await this.settings.read(tx);
    const warehouseId = dto.warehouseId ?? cfg.defaultWarehouseId;
    if (!warehouseId)
      throw new ConflictException(
        'Choose a warehouse or set the default warehouse in the retail settings',
      );
    if (!cfg.salesLedgerId)
      throw new ConflictException(
        'Set the sales ledger in the retail settings first',
      );
    const payments = dto.payments ?? [];
    const paidMinor = payments.reduce((s, p) => s + BigInt(p.amountMinor), 0n);
    const unpaidMinor = calc.total - paidMinor;
    const receivableLedgerId =
      unpaidMinor > 0n && dto.partyId
        ? await this.accounting.receivableLedgerId(tx, dto.partyId)
        : null;
    const modes =
      payments.length > 0
        ? await tx
            .select()
            .from(retailPaymentMode)
            .where(
              inArray(
                retailPaymentMode.id,
                payments.map((p) => p.modeId),
              ),
            )
        : [];
    const mode = new Map(modes.map((m) => [m.id, m]));
    for (const p of payments) {
      const m = mode.get(p.modeId);
      if (!m) throw new NotFoundException('A payment mode was not found');
      if (!m.isActive)
        throw new BadRequestException(`Payment mode ${m.name} is not active`);
    }
    const facts = await this.stock.itemFacts(
      tx,
      dto.lines.map((l) => l.itemId),
    );
    for (const l of dto.lines)
      if (!facts.has(l.itemId))
        throw new NotFoundException('An item was not found');
    await this.assertLots(tx, dto, facts);

    const billId = randomUUID();
    const { formatted } = await this.numbering.next(tx, 'retail.bill', '', {
      prefix: cfg.billPrefix,
      padding: cfg.codePadding,
    });
    const typeId = await this.accounting.voucherTypeIdOfKind(tx, 'sales');
    const voucher = await this.posting.postWithin(tx, {
      voucherTypeId: typeId,
      voucherDate: dto.billDate,
      currency: calc.currency,
      narration: `Retail bill ${formatted}`,
      branchId: dto.branchId,
      idempotencyKey: `${dto.idempotencyKey}:voucher`,
      source: { type: 'retail_bill', id: billId },
      taxLines: calc.taxLines,
      actorId: tenant.userId,
      lines: [
        ...payments.map((p) => ({
          ledgerId: mode.get(p.modeId)!.ledgerId,
          side: 'debit' as const,
          minor: BigInt(p.amountMinor),
          narration: `Retail bill ${formatted}`,
        })),
        ...(receivableLedgerId && unpaidMinor > 0n
          ? [
              {
                ledgerId: receivableLedgerId,
                side: 'debit' as const,
                minor: unpaidMinor,
                narration: `Retail bill ${formatted} (credit)`,
              },
            ]
          : []),
        ...calc.net.map((minor, i) => ({
          ledgerId: cfg.salesLedgerId!,
          side: 'credit' as const,
          minor,
          narration: facts.get(dto.lines[i].itemId)!.name,
        })),
        ...calc.taxLedger.map((t) => ({
          ledgerId: t.ledgerId,
          side: 'credit' as const,
          minor: t.minor,
          narration: 'Tax',
        })),
      ].filter((l) => l.minor > 0n),
    });
    // An item tracked by lot is always issued in full from its lot; only plain items can be sold without stock.
    const tracked = (l: { itemId: string }) =>
      facts.get(l.itemId)!.tracking !== 'none';
    const stocked = dto.lines.filter(
      (l) => facts.get(l.itemId)!.isStocked && !tracked(l),
    );
    // With billing without stock on, only what is on hand is issued; the rest is billed and moves no stock.
    const issued = new Map<string, bigint>();
    const unissued = dto.lines.map(() => 0n);
    if (stocked.length > 0 && cfg.allowWithoutStock) {
      const have = await this.stock.availableQuantities(
        tx,
        stocked.map((l) => ({ itemId: l.itemId, warehouseId })),
      );
      const left = new Map([...have].map(([k, v]) => [k, onHandQty(v)]));
      dto.lines.forEach((l, i) => {
        if (!facts.get(l.itemId)!.isStocked) return;
        const key = `${l.itemId}:${warehouseId}`;
        const { issue, short } = splitByStock(l.quantity, left.get(key) ?? 0n);
        left.set(key, (left.get(key) ?? 0n) - issue);
        issued.set(`${i}`, issue);
        unissued[i] = short;
      });
    }
    const issueLines = [
      ...stocked
        .map((l) => ({ l, i: dto.lines.indexOf(l) }))
        .filter(
          ({ i }) => !cfg.allowWithoutStock || (issued.get(`${i}`) ?? 0n) > 0n,
        )
        .map(({ l, i }) => ({
          itemId: l.itemId,
          warehouseId,
          quantity: cfg.allowWithoutStock
            ? showQty(issued.get(`${i}`) ?? 0n)
            : l.quantity,
        })),
      ...dto.lines.filter(tracked).map((l) => ({
        itemId: l.itemId,
        warehouseId,
        quantity: l.quantity,
        lotId: l.lotId,
      })),
    ];
    const issue = issueLines.length
      ? await this.stock.postWithin(tenant, tx, 'issue', {
          documentDate: dto.billDate,
          currency: calc.currency,
          narration: `Retail bill ${formatted}`,
          idempotencyKey: `${dto.idempotencyKey}:stock`,
          lines: issueLines,
        })
      : null;
    const [row] = await tx
      .insert(retailBill)
      .values({
        id: billId,
        number: formatted,
        billDate: dto.billDate,
        branchId: dto.branchId,
        warehouseId,
        partyId: dto.partyId,
        currency: calc.currency,
        subtotalMinor: calc.subtotal,
        taxMinor: calc.tax,
        totalMinor: calc.total,
        voucherId: voucher.voucher.id,
        stockDocumentId: issue?.id,
        idempotencyKey: dto.idempotencyKey,
        requestHash: hash,
        createdBy: tenant.userId,
      })
      .returning();
    await tx.insert(retailBillLine).values(
      dto.lines.map((l, i) => ({
        billId,
        lineNo: i + 1,
        itemId: l.itemId,
        quantity: l.quantity,
        unissuedQuantity: showQty(unissued[i]),
        lotId: l.lotId,
        unitPriceMinor: BigInt(l.unitPriceMinor),
        discountMinor: BigInt(l.discountMinor ?? '0'),
        taxCodeId: l.taxCodeId,
        amountMinor: calc.amounts[i],
      })),
    );
    if (payments.length > 0) {
      await tx.insert(retailBillPayment).values(
        payments.map((p) => ({
          billId,
          modeId: p.modeId,
          amountMinor: BigInt(p.amountMinor),
        })),
      );
    }
    return { ...toApi(row), replayed: false };
  }

  /**
   * An item tracked by lot is sold from a named lot of that item that has not expired by the bill date; any other
   * item names no lot.
   */
  private async assertLots(
    tx: NodePgDatabase,
    dto: BillPreviewDto,
    facts: Map<string, { name: string; tracking: string }>,
  ) {
    const named = dto.lines.flatMap((l) => (l.lotId ? [l.lotId] : []));
    const lots = await this.stock.lotFacts(tx, named);
    for (const l of dto.lines) {
      const item = facts.get(l.itemId)!;
      if (item.tracking === 'none') {
        if (l.lotId)
          throw new BadRequestException(`${item.name} is not tracked by lot`);
        continue;
      }
      if (!l.lotId)
        throw new BadRequestException(`${item.name}: choose the lot to sell`);
      const lot = lots.get(l.lotId);
      if (!lot || lot.itemId !== l.itemId)
        throw new BadRequestException(`${item.name}: that lot does not exist`);
      if (lot.expiryDate && lot.expiryDate < dto.billDate)
        throw new ConflictException(
          `${item.name}: lot ${lot.lotNo} expired on ${lot.expiryDate}`,
        );
    }
  }

  /** Takes a whole bill back: the sale journal is reversed and the stock returns at the cost it left at. */
  async returnBill(tenant: TenantContext, id: string, dto: ReturnBillDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [bill] = await tx
          .select()
          .from(retailBill)
          .where(eq(retailBill.id, id))
          .for('update');
        assertFound(bill, 'Bill');
        if (bill.status === 'returned') {
          if (
            bill.returnReason === dto.reason &&
            bill.returnedOn === dto.returnDate
          )
            return { ...toApi(bill), replayed: true };
          throw new ConflictException('This bill was already returned');
        }
        if ((await returnedMinor(tx, [id])).has(id))
          throw new ConflictException(
            'Items of this bill were already returned: return the rest item by item',
          );
        const reversal = await this.posting.reverseWithin(tx, bill.voucherId, {
          voucherDate: dto.returnDate,
          narration: `Return of ${bill.number}: ${dto.reason}`,
          idempotencyKey: `${dto.idempotencyKey}:voucher`,
          actorId: tenant.userId,
        });
        const back = bill.stockDocumentId
          ? await this.stock.reverseWithin(tenant, tx, bill.stockDocumentId, {
              documentDate: dto.returnDate,
              idempotencyKey: `${dto.idempotencyKey}:stock`,
            })
          : null;
        const [row] = await tx
          .update(retailBill)
          .set({
            status: 'returned',
            returnedOn: dto.returnDate,
            returnReason: dto.reason,
            returnVoucherId: reversal.voucher.id,
            returnStockDocumentId: back?.id,
          })
          .where(eq(retailBill.id, id))
          .returning();
        return { ...toApi(row), replayed: false };
      }),
    );
  }

  list(tenant: TenantContext, q: ListQueryDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const page = await listAndCount(db, retailBill, q, LIST);
      const back = await returnedMinor(
        db,
        page.rows.map((r) => r.id),
      );
      return {
        ...page,
        rows: page.rows.map((r) => ({
          ...toApi(r),
          returnedMinor: (back.get(r.id) ?? 0n).toString(),
        })),
      };
    });
  }

  async get(tenant: TenantContext, id: string) {
    const bill = await this.getBill(tenant, id);
    return {
      ...bill,
      taxLines: await this.taxes.linesOf(tenant, bill.voucherId),
    };
  }

  private async getBill(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [bill] = await db
        .select()
        .from(retailBill)
        .where(eq(retailBill.id, id));
      assertFound(bill, 'Bill');
      const lines = await db
        .select()
        .from(retailBillLine)
        .where(eq(retailBillLine.billId, id))
        .orderBy(asc(retailBillLine.lineNo));
      const payments = await db
        .select({
          modeId: retailBillPayment.modeId,
          name: retailPaymentMode.name,
          amountMinor: retailBillPayment.amountMinor,
        })
        .from(retailBillPayment)
        .innerJoin(
          retailPaymentMode,
          eq(retailPaymentMode.id, retailBillPayment.modeId),
        )
        .where(eq(retailBillPayment.billId, id));
      const facts = await this.stock.itemFacts(
        db,
        lines.map((l) => l.itemId),
      );
      return {
        ...toApi(bill),
        lines: lines.map((l) => ({
          lineNo: l.lineNo,
          itemId: l.itemId,
          sku: facts.get(l.itemId)?.sku ?? '',
          item: facts.get(l.itemId)?.name ?? '',
          quantity: l.quantity,
          unitPriceMinor: l.unitPriceMinor.toString(),
          discountMinor: l.discountMinor.toString(),
          taxCodeId: l.taxCodeId,
          amountMinor: l.amountMinor.toString(),
        })),
        payments: payments.map((p) => ({
          ...p,
          amountMinor: p.amountMinor.toString(),
        })),
      };
    });
  }

  /** Line amounts, then tax from the tax plan (null when no line has a tax code). Reads only. */
  private async calculate(
    tenant: TenantContext,
    dto: BillPreviewDto,
  ): Promise<Calc> {
    const { baseCurrency } = await this.accounting.get(tenant);
    if (!baseCurrency)
      throw new ConflictException(
        'Set the base currency in the accounting settings first',
      );
    const cfg = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.settings.read(db),
    );
    let amounts: bigint[];
    try {
      amounts = dto.lines.map((l: BillLineDto) =>
        discounted(
          lineAmount(
            l.quantity,
            BigInt(l.unitPriceMinor),
            currency(baseCurrency),
            cfg.roundingMode as RoundingMode,
          ),
          BigInt(l.discountMinor ?? '0'),
        ),
      );
    } catch (e) {
      if (e instanceof RetailRuleError)
        throw new BadRequestException(e.message);
      throw e;
    }
    const resolvedTax = await this.tenantDb.withTenantDb(tenant, (db) =>
      Promise.all(
        dto.lines.map(async (l) => {
          if (l.taxCodeId !== undefined) {
            return { taxCodeId: l.taxCodeId, priceIncludesTax: undefined };
          }
          const eff = await this.inventoryPort.effectiveTaxCode(
            db,
            l.itemId,
            dto.billDate,
          );
          return {
            taxCodeId: eff?.taxCodeId ?? undefined,
            priceIncludesTax: eff?.priceIncludesTax,
          };
        }),
      ),
    );
    const partyId = 'partyId' in dto ? dto.partyId : undefined;
    const priceInclusive =
      dto.priceInclusive ??
      resolvedTax.some((r) => r.priceIncludesTax === true);
    const plan = await this.taxes.planDocument(tenant, {
      docKind: 'sales',
      date: dto.billDate,
      currency: baseCurrency,
      items: amounts.map((amount, i) => ({
        amount,
        taxCodeId: resolvedTax[i].taxCodeId,
      })),
      partyId,
      counterpartyIsLocal: !partyId,
      priceInclusive,
      branchId: dto.branchId,
    });
    const net = plan ? plan.itemAmounts : amounts;
    const taxLedger = plan ? plan.ledgerLines : [];
    const subtotal = net.reduce((s, x) => s + x, 0n);
    const tax = taxLedger.reduce((s, x) => s + x.minor, 0n);
    return {
      currency: baseCurrency,
      amounts,
      net,
      taxLedger,
      taxLines: plan?.taxLines,
      subtotal,
      tax,
      total: subtotal + tax,
    };
  }
}

interface Calc {
  currency: string;
  amounts: bigint[];
  net: bigint[];
  taxLedger: Array<{ ledgerId: string; minor: bigint }>;
  taxLines: Parameters<PostingService['postWithin']>[1]['taxLines'];
  subtotal: bigint;
  tax: bigint;
  total: bigint;
}
