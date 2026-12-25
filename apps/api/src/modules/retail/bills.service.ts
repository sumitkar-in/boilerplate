import { SalesFactsService } from './sales-facts.service';
import { BillFieldsService } from './bill-fields.service';
import { permits } from '../../core/approvals';
import { needsApproval } from './approval';
import { UsersService } from '../../core/users/users.service';
import type { BillListQueryDto } from './dto/list.dto';
import { DiscountsService } from './discounts.service';
import { RegisterClaimService } from './register-claim.service';
import { gstNumberProblem } from './domain/gst-number';
import {
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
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
  TaxDocumentsService,
  PartyCreditService,
  creditWarning,
} from '../accounting';
import { LoyaltyService } from './loyalty.service';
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
  EXCHANGE_KIND,
  retailPaymentMode,
} from './entities/retail';
import { retailStoreOrder } from './entities/store';
import { fullyReturned, returnedMinor } from './returned';
import { BranchAccessService } from '../../core/org';
import { assertVisible, inBranches } from './branch';
import { RetailSettingsService } from './settings.service';
import { couponDiscount, spreadDiscount } from './domain/discount';
import {
  retailBillDraft,
  retailCoupon,
  retailSeries,
} from './entities/billing';
import {
  InvoiceSnapshotService,
  printedParties,
  type InvoiceSnapshot,
} from './invoice-snapshot';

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
  billDiscountMinor: b.billDiscountMinor.toString(),
  redeemedMinor: b.redeemedMinor.toString(),
  subtotalMinor: b.subtotalMinor.toString(),
  taxMinor: b.taxMinor.toString(),
  totalMinor: b.totalMinor.toString(),
});

/** A counter bill: one sale journal and one stock issue, committed together or not at all (ADR 0101). */
@Injectable()
export class BillsService {
  constructor(
    private readonly register: RegisterClaimService,
    private readonly discounts: DiscountsService,
    private readonly tenantDb: TenantDbService,
    private readonly settings: RetailSettingsService,
    private readonly accounting: AccountingSettingsService,
    private readonly posting: PostingService,
    private readonly taxes: TaxService,
    private readonly documents: TaxDocumentsService,
    private readonly stock: StockService,
    private readonly inventoryPort: InventoryPort,
    private readonly numbering: NumberingService,
    private readonly access: BranchAccessService,
    private readonly users: UsersService,
    private readonly snapshots: InvoiceSnapshotService,
    private readonly credit: PartyCreditService,
    private readonly loyalty: LoyaltyService,
    private readonly billFields: BillFieldsService,
    private readonly sales: SalesFactsService,
  ) {}

  /** The amounts and tax of a draft bill, without posting; the counter shows this as the cart changes. */
  async preview(
    tenant: TenantContext,
    dto: BillPreviewDto,
    /** Where a sale without a party is delivered; set by the server, never from a request. */
    jurisdiction?: string,
  ) {
    const calc = await this.calculate(tenant, dto, jurisdiction);
    const discount = await this.tenantDb.withTenantDb(tenant, async (db) =>
      this.discounts.assess(
        db,
        tenant,
        dto,
        calc,
        await this.settings.read(db),
      ),
    );
    return {
      discount,
      currency: calc.currency,
      lines: calc.amounts.map((a, i) => ({
        lineNo: i + 1,
        amountMinor: a.toString(),
        netMinor: calc.net[i].toString(),
      })),
      subtotalMinor: calc.subtotal.toString(),
      taxMinor: calc.tax.toString(),
      totalMinor: calc.total.toString(),
      billDiscountMinor: calc.billDiscount.toString(),
      taxCodeIds: calc.taxCodeIds.map((id) => id ?? null),
      priceInclusive: calc.priceInclusive,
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

  /** Asks a manager to allow this bill's discount. */
  async askApproval(tenant: TenantContext, dto: BillPreviewDto) {
    const calc = await this.calculate(tenant, dto);
    const total = billTotal({
      itemMinor: calc.net,
      taxMinor: calc.taxLedger.map((t) => t.minor),
    });
    return this.discounts.request(tenant, dto, { ...calc, total });
  }

  async create(
    tenant: TenantContext,
    dto: CreateBillDto,
    /** Set by jobs billing what was agreed beforehand; never comes from a request. */
    unlimited = false,
    /** Set when an approved document is being billed; never comes from a request. */
    approved = false,
  ) {
    const hash = hashOf({ ...dto, idempotencyKey: undefined });
    const prepared = await this.prepare(tenant, dto, approved);
    this.assertSettles(prepared.total, dto);
    if (dto.salespersonId)
      await this.sales.assertSalesperson(tenant, dto.salespersonId);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction((tx) =>
        this.createWithin(
          tenant,
          tx,
          dto,
          hash,
          prepared,
          undefined,
          unlimited,
        ),
      ),
    );
  }

  /** What has to be read before the bill's transaction opens. */
  async prepare(
    tenant: TenantContext,
    dto: CreateBillDto,
    approved = false,
    jurisdiction?: string,
  ) {
    await this.access.assertCanPost(tenant, dto.branchId);
    const calc = await this.calculate(tenant, dto, jurisdiction);
    const total = billTotal({
      itemMinor: calc.net,
      taxMinor: calc.taxLedger.map((t) => t.minor),
    });
    if (total === 0n)
      throw new BadRequestException('A bill must have a value above nil');
    if (!approved && !permits(tenant, 'retail:bills:approve')) {
      const { approvalAboveMinor } = await this.tenantDb.withTenantDb(
        tenant,
        (db) => this.settings.read(db),
      );
      if (needsApproval(total, approvalAboveMinor))
        throw new ForbiddenException(
          'A bill of this value needs approval: raise it as a sales document and send it for approval',
        );
    }
    const snapshot = await this.snapshots.take(
      tenant,
      dto.partyId,
      dto.shipToId,
      dto.branchId,
    );
    snapshot.fields = await this.billFields.answers(tenant, dto.customFields);
    return { calc, total, snapshot };
  }

  assertSettles(total: bigint, dto: CreateBillDto) {
    try {
      assertPaid(
        total,
        (dto.payments ?? []).map((p) => BigInt(p.amountMinor)),
        Boolean(dto.partyId),
      );
    } catch (e) {
      if (e instanceof RetailRuleError)
        throw new BadRequestException(e.message);
      throw e;
    }
  }

  async createWithin(
    tenant: TenantContext,
    tx: NodePgDatabase,
    dto: CreateBillDto,
    hash: string,
    { calc, snapshot }: { calc: Calc; snapshot: InvoiceSnapshot },
    /** The system's exchange mode, when goods taken back pay for part of this bill. */
    exchangeModeId?: string,
    unlimited = false,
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
    if (!unlimited) await this.discounts.enforce(tx, tenant, dto, calc, cfg);
    const warehouseId =
      dto.warehouseId ??
      (await this.stock.warehouseFor(tx, dto.branchId, cfg.defaultWarehouseId));
    if (!warehouseId)
      throw new ConflictException(
        'Choose a warehouse or set the default warehouse in the retail settings',
      );
    await this.stock.assertSameCompany(tx, warehouseId, dto.branchId);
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
      if (m.kind === EXCHANGE_KIND && m.id !== exchangeModeId)
        throw new BadRequestException('This mode belongs to the system');
    }
    // Before numbering and posting, so that closing a drawer and billing lock in the same order.
    const registerSessionId = await this.register.claim(
      tx,
      tenant,
      dto.branchId,
      payments.map((p) => p.modeId),
    );
    const facts = await this.stock.itemFacts(
      tx,
      dto.lines.map((l) => l.itemId),
    );
    for (const l of dto.lines)
      if (!facts.has(l.itemId))
        throw new NotFoundException('An item was not found');
    await this.assertLots(tx, dto, facts);
    const hsn = await this.taxes.hsnCodes(
      tx,
      [...facts.values()].flatMap((f) => (f.hsnCodeId ? [f.hsnCodeId] : [])),
    );
    if (dto.couponCode) await this.redeem(tx, dto, calc);
    if (dto.draftId) {
      const used = await tx
        .delete(retailBillDraft)
        .where(eq(retailBillDraft.id, dto.draftId))
        .returning({ id: retailBillDraft.id });
      if (used.length === 0)
        throw new ConflictException('That held bill was already billed');
    }
    if (dto.replacesBillId) {
      // The replacement would lose the delivery state the shop gave, and the order would keep the old bill.
      const [ordered] = await tx
        .select({ id: retailStoreOrder.id })
        .from(retailStoreOrder)
        .where(eq(retailStoreOrder.billId, dto.replacesBillId));
      if (ordered)
        throw new ConflictException(
          'This bill came from an online order: return it instead of replacing it',
        );
      await this.returnWithin(tenant, tx, dto.replacesBillId, {
        returnDate: dto.billDate,
        reason: 'Replaced by a corrected bill',
        idempotencyKey: `${dto.idempotencyKey}:replaced`,
      });
    }

    // Checked after a replaced bill is taken back, so its own debt is not counted twice.
    const warnings =
      receivableLedgerId && dto.partyId
        ? await this.creditCheck(tx, cfg.creditLimitAction, {
            partyId: dto.partyId,
            unpaidMinor,
            currency: calc.currency,
          })
        : [];

    if (dto.redeemPoints) {
      // The lock makes two bills spending the same points wait for each other.
      await this.credit.standing(tx, dto.partyId!, true);
      await this.loyalty.assertSpendable(
        tx,
        cfg,
        dto.partyId!,
        dto.redeemPoints,
        dto.billDate,
      );
    }

    const billId = randomUUID();
    const series = dto.seriesId ? await this.series(tx, dto.seriesId) : null;
    const { formatted } = await this.numbering.next(
      tx,
      'retail.bill',
      series?.code ?? '',
      { prefix: series?.prefix ?? cfg.billPrefix, padding: cfg.codePadding },
    );
    const taxDocument = await this.documents.describe(tenant, {
      kind: 'sales',
      documentNo: formatted,
      date: dto.billDate,
      partyId: dto.partyId,
      branchId: dto.branchId,
      counterpartyJurisdiction: calc.jurisdiction,
      taxLines: calc.taxLines,
      items: dto.lines.map((l, i) => {
        const f = facts.get(l.itemId)!;
        return {
          taxCodeId: calc.taxCodeIds[i],
          hsnCode: hsn.get(f.hsnCodeId ?? ''),
          unitCode: f.unitCode,
          quantity: l.quantity,
          taxableMinor: calc.net[i],
        };
      }),
    });
    // GST limits what an invoice number may look like, for a registered seller.
    if (taxDocument.sellerGstin) {
      const problem = gstNumberProblem(formatted);
      if (problem) throw new BadRequestException(problem);
    }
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
      taxDocument,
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
                // Raises an open item, so later receipts and advances can be matched to this bill.
                bill: { billNo: formatted },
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
        registerSessionId,
        billDiscountMinor: calc.billDiscount,
        redeemedPoints: dto.redeemPoints ?? 0,
        redeemedMinor: calc.redeemedMinor,
        priceInclusive: calc.priceInclusive,
        couponCode: dto.couponCode,
        seriesId: dto.seriesId,
        replacesBillId: dto.replacesBillId,
        // A bill issued again stays with whoever made the sale.
        salespersonId:
          dto.salespersonId ??
          (dto.replacesBillId
            ? (
                await tx
                  .select({ by: retailBill.salespersonId })
                  .from(retailBill)
                  .where(eq(retailBill.id, dto.replacesBillId))
              )[0]?.by
            : undefined),
        invoiceSnapshot: {
          ...printedParties(snapshot, taxDocument),
        },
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
        taxCodeId: calc.taxCodeIds[i],
        amountMinor: calc.amounts[i],
        billDiscountMinor: calc.shares[i],
        hsnCode: hsn.get(facts.get(l.itemId)!.hsnCodeId ?? '') ?? null,
        unitCode: facts.get(l.itemId)!.unitCode,
      })),
    );
    if (payments.length > 0) {
      await tx.insert(retailBillPayment).values(
        payments.map((p) => ({
          billId,
          modeId: p.modeId,
          amountMinor: BigInt(p.amountMinor),
          reference: p.reference,
        })),
      );
    }
    if (dto.partyId)
      await this.loyalty.record(
        tx,
        cfg,
        { id: billId, partyId: dto.partyId, billDate: dto.billDate },
        calc.total,
        dto.redeemPoints ?? 0,
      );
    return { ...toApi(row), replayed: false, warnings };
  }

  private async creditCheck(
    tx: NodePgDatabase,
    action: 'warn' | 'block',
    sale: { partyId: string; unpaidMinor: bigint; currency: string },
  ) {
    const s = await this.credit.standing(tx, sale.partyId, true);
    const warning = creditWarning({
      limitMinor: s.limitMinor,
      limitCurrency: s.limitCurrency,
      exposureMinor: s.outstandingMinor + sale.unpaidMinor,
      currency: sale.currency,
    });
    if (!warning) return [];
    if (action === 'block')
      throw new ConflictException(
        'This sale would take the customer past the credit limit: take payment or raise the limit',
      );
    return [
      {
        code: warning.code,
        limitMinor: warning.limitMinor.toString(),
        exposureMinor: warning.exposureMinor.toString(),
        currency: warning.currency,
      },
    ];
  }

  /** Counts the use under a row lock, so the last use of a coupon goes to one bill only. */
  private async redeem(tx: NodePgDatabase, dto: CreateBillDto, calc: Calc) {
    const coupon = await this.coupon(tx, dto.couponCode!, true);
    this.rule(() => couponDiscount(coupon, calc.couponBase, dto.billDate));
    await tx
      .update(retailCoupon)
      .set({ usedCount: coupon.usedCount + 1 })
      .where(eq(retailCoupon.id, coupon.id));
  }

  private async coupon(db: NodePgDatabase, code: string, lock = false) {
    const query = db
      .select()
      .from(retailCoupon)
      .where(eq(sql`lower(${retailCoupon.code})`, code.toLowerCase()));
    const [row] = await (lock ? query.for('update') : query);
    if (!row) throw new NotFoundException('That coupon does not exist');
    return row;
  }

  private async series(db: NodePgDatabase, id: string) {
    const [row] = await db
      .select()
      .from(retailSeries)
      .where(eq(retailSeries.id, id));
    if (!row?.isActive)
      throw new BadRequestException('That numbering series is not available');
    return row;
  }

  private rule<T>(run: () => T): T {
    try {
      return run();
    } catch (e) {
      if (e instanceof RetailRuleError)
        throw new BadRequestException(e.message);
      throw e;
    }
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
      db.transaction((tx) => this.returnWithin(tenant, tx, id, dto)),
    );
  }

  private async returnWithin(
    tenant: TenantContext,
    tx: NodePgDatabase,
    id: string,
    dto: ReturnBillDto,
  ) {
    const [bill] = await tx
      .select()
      .from(retailBill)
      .where(eq(retailBill.id, id))
      .for('update');
    assertFound(bill, 'Bill');
    await this.access.assertCanPost(tenant, bill.branchId);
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
    const paidWith = await tx
      .select({
        modeId: retailBillPayment.modeId,
        kind: retailPaymentMode.kind,
      })
      .from(retailBillPayment)
      .innerJoin(
        retailPaymentMode,
        eq(retailPaymentMode.id, retailBillPayment.modeId),
      )
      .where(eq(retailBillPayment.billId, id));
    // Reversing it whole would put the netted value back on the clearing account for good.
    if (paidWith.some((p) => p.kind === EXCHANGE_KIND))
      throw new ConflictException(
        'This bill came from an exchange: return its items instead',
      );
    const returnSessionId = await this.register.claim(
      tx,
      tenant,
      bill.branchId,
      paidWith.map((p) => p.modeId),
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
        returnSessionId,
        returnedBy: tenant.userId,
      })
      .where(eq(retailBill.id, id))
      .returning();
    await this.loyalty.takeBack(tx, await this.settings.read(tx), {
      billId: id,
      refId: id,
      date: dto.returnDate,
      billMinor: bill.totalMinor,
      returnedBefore: 0n,
      returnedNow: bill.totalMinor,
    });
    return { ...toApi(row), replayed: false };
  }

  async cashiers(tenant: TenantContext) {
    const scope = await this.access.scope(tenant);
    const found = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .selectDistinct({ id: retailBill.createdBy })
        .from(retailBill)
        .where(and(...inBranches(retailBill.branchId, scope))),
    );
    const names = await this.users.namesOf(found.flatMap((f) => f.id ?? []));
    return [...names]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async list(tenant: TenantContext, q: BillListQueryDto) {
    const scope = await this.access.scope(tenant);
    const chosen = q.branchId
      ? inBranches(retailBill.branchId, [q.branchId])
      : [];
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const page = await listAndCount(db, retailBill, q, LIST, [
        ...inBranches(retailBill.branchId, scope),
        ...chosen,
        ...(q.cashierId ? [eq(retailBill.createdBy, q.cashierId)] : []),
      ]);
      const back = await returnedMinor(
        db,
        page.rows.map((r) => r.id),
      );
      const done = await fullyReturned(
        db,
        'sale',
        page.rows.map((r) => r.id),
      );
      const names = await this.users.namesOf(
        page.rows.flatMap((r) => r.createdBy ?? []),
      );
      return {
        ...page,
        rows: page.rows.map((r) => ({
          ...toApi(r),
          cashierName: names.get(r.createdBy ?? '') ?? '',
          returnedMinor: (back.get(r.id) ?? 0n).toString(),
          fullyReturned: done.has(r.id),
        })),
      };
    });
  }

  /** One customer's bills in the user's branches, with what was paid on each at the counter. */
  async ofParty(tenant: TenantContext, partyId: string, q: ListQueryDto) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const page = await listAndCount(db, retailBill, q, LIST, [
        eq(retailBill.partyId, partyId),
        ...inBranches(retailBill.branchId, scope),
      ]);
      const ids = page.rows.map((r) => r.id);
      const paid = ids.length
        ? await db
            .select({
              billId: retailBillPayment.billId,
              minor: sql<string>`sum(${retailBillPayment.amountMinor})::text`,
            })
            .from(retailBillPayment)
            .where(inArray(retailBillPayment.billId, ids))
            .groupBy(retailBillPayment.billId)
        : [];
      const by = new Map(paid.map((p) => [p.billId, p.minor]));
      return {
        ...page,
        rows: page.rows.map((r) => ({
          ...toApi(r),
          paidMinor: by.get(r.id) ?? '0',
        })),
      };
    });
  }

  /** Whether money for this bill went into the drawer. */
  tookCash(tenant: TenantContext, billId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const paid = await db
        .select({ modeId: retailBillPayment.modeId })
        .from(retailBillPayment)
        .where(eq(retailBillPayment.billId, billId));
      return this.register.hasCash(
        db,
        paid.map((p) => p.modeId),
      );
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
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [bill] = await db
        .select()
        .from(retailBill)
        .where(eq(retailBill.id, id));
      assertFound(bill, 'Bill');
      assertVisible(scope, bill.branchId, 'Bill');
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
          reference: retailBillPayment.reference,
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
      const units = await this.stock.lotFacts(
        db,
        lines.flatMap((l) => (l.lotId ? [l.lotId] : [])),
      );
      return {
        ...toApi(bill),
        lines: lines.map((l) => ({
          tracking: facts.get(l.itemId)?.tracking ?? 'none',
          lotNo: units.get(l.lotId ?? '')?.lotNo ?? null,
          imei2: units.get(l.lotId ?? '')?.imei2 ?? null,
          lineNo: l.lineNo,
          itemId: l.itemId,
          sku: facts.get(l.itemId)?.sku ?? '',
          item: facts.get(l.itemId)?.name ?? '',
          quantity: l.quantity,
          unitPriceMinor: l.unitPriceMinor.toString(),
          discountMinor: l.discountMinor.toString(),
          billDiscountMinor: l.billDiscountMinor.toString(),
          hsnCode: l.hsnCode,
          unitCode: l.unitCode,
          lotId: l.lotId,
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
    jurisdiction?: string,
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
    const couponBase = amounts.reduce((x, y) => x + y, 0n);
    let billDiscount = BigInt(dto.billDiscountMinor ?? '0');
    if (dto.couponCode) {
      const coupon = await this.tenantDb.withTenantDb(tenant, (db) =>
        this.coupon(db, dto.couponCode!),
      );
      billDiscount += this.rule(() =>
        couponDiscount(coupon, couponBase, dto.billDate),
      );
    }
    const redeemedMinor =
      BigInt(dto.redeemPoints ?? 0) * cfg.loyaltyPointValueMinor;
    if (dto.redeemPoints) {
      if (!cfg.loyaltyEnabled || !dto.partyId)
        throw new BadRequestException(
          'Points need a customer and loyalty switched on',
        );
      billDiscount += redeemedMinor;
    }
    const shares = this.rule(() =>
      spreadDiscount(amounts, billDiscount, currency(baseCurrency)),
    );
    // Tax, refunds and the invoice all work from the value after the bill discount.
    amounts = amounts.map((x, i) => x - shares[i]);
    const resolvedTax = await this.tenantDb.withTenantDb(tenant, (db) =>
      Promise.all(
        dto.lines.map(async (l) => {
          if (l.taxCodeId !== undefined) {
            // null is "no tax"; only a code left out takes the item's default.
            return {
              taxCodeId: l.taxCodeId ?? undefined,
              priceIncludesTax: undefined,
            };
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
      counterpartyJurisdiction: jurisdiction,
      priceInclusive,
      branchId: dto.branchId,
    });
    const net = plan ? plan.itemAmounts : amounts;
    const taxLedger = plan ? plan.ledgerLines : [];
    const subtotal = net.reduce((s, x) => s + x, 0n);
    const tax = taxLedger.reduce((s, x) => s + x.minor, 0n);
    return {
      jurisdiction,
      currency: baseCurrency,
      amounts,
      net,
      taxLedger,
      taxLines: plan?.taxLines,
      taxCodeIds: resolvedTax.map((r) => r.taxCodeId),
      shares,
      billDiscount,
      redeemedMinor,
      couponBase,
      priceInclusive,
      subtotal,
      tax,
      total: subtotal + tax,
    };
  }
}

interface Calc {
  jurisdiction?: string;
  currency: string;
  amounts: bigint[];
  net: bigint[];
  taxLedger: Array<{ ledgerId: string; minor: bigint }>;
  taxLines: Parameters<PostingService['postWithin']>[1]['taxLines'];
  taxCodeIds: Array<string | undefined>;
  shares: bigint[];
  billDiscount: bigint;
  redeemedMinor: bigint;
  couponBase: bigint;
  priceInclusive: boolean;
  subtotal: bigint;
  tax: bigint;
  total: bigint;
}
