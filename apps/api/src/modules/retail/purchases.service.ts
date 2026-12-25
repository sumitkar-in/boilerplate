import type { BranchListQueryDto } from './dto/list.dto';
import { docFacts } from './doc-facts';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { currency, type RoundingMode } from '../../core/money';
import { NumberingService } from '../../core/numbering';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  AccountingSettingsService,
  InvoicesService,
  TaxService,
} from '../accounting';
import { InventoryPort, StockService } from '../inventory';
import type { CreatePurchaseDto } from './dto/retail.dto';
import type { PurchasePreviewDto } from './dto/returns.dto';
import { fullyReturned, returnedMinor } from './returned';
import { discounted, lineAmount, RetailRuleError } from './domain/retail';
import { retailPurchase, retailPurchaseLine } from './entities/retail';
import { BranchAccessService } from '../../core/org';
import { assertVisible, inBranches } from './branch';
import { RetailSettingsService } from './settings.service';

const hashOf = (v: unknown) =>
  createHash('sha256').update(JSON.stringify(v)).digest('hex');

const LIST: ListQueryConfig = {
  fields: {
    number: retailPurchase.number,
    supplierBillNo: retailPurchase.supplierBillNo,
    purchaseDate: retailPurchase.purchaseDate,
    status: retailPurchase.status,
    totalMinor: retailPurchase.totalMinor,
    createdAt: retailPurchase.createdAt,
  },
  searchFields: ['number', 'supplierBillNo'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

export const purchaseToApi = (p: typeof retailPurchase.$inferSelect) => ({
  ...p,
  subtotalMinor: p.subtotalMinor.toString(),
  taxMinor: p.taxMinor.toString(),
  totalMinor: p.totalMinor.toString(),
});

/**
 * A purchase entry books the supplier bill: Dr stock received not billed (and input tax), Cr the supplier.
 * Goods arrive later through a GRN, which moves the stock in and clears the same ledger (ADR 0101).
 */
@Injectable()
export class PurchasesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: RetailSettingsService,
    private readonly accounting: AccountingSettingsService,
    private readonly invoices: InvoicesService,
    private readonly stock: StockService,
    private readonly inventoryPort: InventoryPort,
    private readonly numbering: NumberingService,
    private readonly taxes: TaxService,
    private readonly access: BranchAccessService,
  ) {}

  async create(tenant: TenantContext, dto: CreatePurchaseDto) {
    const { baseCurrency } = await this.accounting.get(tenant);
    if (!baseCurrency)
      throw new ConflictException(
        'Set the base currency in the accounting settings first',
      );
    await this.access.assertCanPost(tenant, dto.branchId);
    const hash = hashOf({ ...dto, idempotencyKey: undefined });
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [prior] = await tx
          .select()
          .from(retailPurchase)
          .where(eq(retailPurchase.idempotencyKey, dto.idempotencyKey));
        if (prior) {
          if (prior.requestHash !== hash)
            throw new ConflictException(
              'This idempotency key was used for a different purchase',
            );
          return { ...purchaseToApi(prior), replayed: true };
        }
        const cfg = await this.settings.read(tx);
        const facts = await this.stock.itemFacts(
          tx,
          dto.lines.map((l) => l.itemId),
        );
        for (const l of dto.lines) {
          const f = facts.get(l.itemId);
          if (!f) throw new NotFoundException('An item was not found');
          if (!f.isStocked)
            throw new BadRequestException(
              `${f.name} is not a stocked item: book it as an expense in Accounting`,
            );
        }
        const { amounts, taxIds } = await this.price(tx, dto, baseCurrency);
        if (amounts.every((a) => a === 0n))
          throw new BadRequestException(
            'A purchase must have a value above nil: receive free goods in Inventory',
          );
        const grniLedgerId = await this.accounting.systemLedgerId(
          tx,
          'stock_received_not_billed',
        );
        const purchaseId = randomUUID();
        const { formatted } = await this.numbering.next(
          tx,
          'retail.purchase',
          '',
          { prefix: cfg.purchasePrefix, padding: cfg.codePadding },
        );
        const taxFacts = await docFacts(
          tx,
          this.stock,
          this.taxes,
          dto.lines.map((l) => l.itemId),
        );
        const voucher = await this.invoices.purchase(
          tenant,
          {
            partyId: dto.partyId,
            billNo: dto.supplierBillNo,
            date: dto.purchaseDate,
            currency: baseCurrency,
            narration: `Retail purchase ${formatted}`,
            branchId: dto.branchId,
            // A purchase line's cost is typed without tax, whatever the tenant's default for documents is.
            priceInclusive: false,
            idempotencyKey: `${dto.idempotencyKey}:voucher`,
            items: dto.lines.map((l, i) => ({
              ledgerId: grniLedgerId,
              amountMinor: amounts[i].toString(),
              taxCodeId: taxIds[i],
              ...taxFacts.get(l.itemId),
              quantity: l.quantity,
              narration: facts.get(l.itemId)!.name,
            })),
          },
          tx,
          grniLedgerId,
        );
        const subtotal = amounts.reduce((s, x) => s + x, 0n);
        const total = BigInt(voucher.totalMinor);
        const [row] = await tx
          .insert(retailPurchase)
          .values({
            id: purchaseId,
            number: formatted,
            supplierBillNo: dto.supplierBillNo,
            purchaseDate: dto.purchaseDate,
            partyId: dto.partyId,
            branchId: dto.branchId,
            currency: baseCurrency,
            subtotalMinor: subtotal,
            taxMinor: total - subtotal,
            totalMinor: total,
            voucherId: voucher.id,
            idempotencyKey: dto.idempotencyKey,
            requestHash: hash,
            createdBy: tenant.userId,
          })
          .returning();
        await tx.insert(retailPurchaseLine).values(
          dto.lines.map((l, i) => ({
            purchaseId,
            lineNo: i + 1,
            itemId: l.itemId,
            quantity: l.quantity,
            unitCostMinor: BigInt(l.unitCostMinor),
            discountMinor: BigInt(l.discountMinor ?? '0'),
            taxCodeId: taxIds[i],
            amountMinor: amounts[i],
          })),
        );
        return { ...purchaseToApi(row), replayed: false };
      }),
    );
  }

  /** Net line amounts and the tax code of each line; posting and preview both price through this. */
  private async price(
    tx: NodePgDatabase,
    dto: PurchasePreviewDto,
    baseCurrency: string,
  ) {
    const cfg = await this.settings.read(tx);
    let amounts: bigint[];
    try {
      amounts = dto.lines.map((l) =>
        discounted(
          lineAmount(
            l.quantity,
            BigInt(l.unitCostMinor),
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
    const taxIds = await Promise.all(
      dto.lines.map(async (l) => {
        // null is "no tax"; only a code left out takes the item's default.
        if (l.taxCodeId !== undefined) return l.taxCodeId ?? undefined;
        const eff = await this.inventoryPort.effectiveTaxCode(
          tx,
          l.itemId,
          dto.purchaseDate,
        );
        return eff?.taxCodeId ?? undefined;
      }),
    );
    return { amounts, taxIds };
  }

  /** The amounts and tax of a draft purchase; nothing is posted. */
  async preview(tenant: TenantContext, dto: PurchasePreviewDto) {
    const { baseCurrency } = await this.accounting.get(tenant);
    if (!baseCurrency)
      throw new ConflictException(
        'Set the base currency in the accounting settings first',
      );
    const { amounts, taxIds } = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.price(db, dto, baseCurrency),
    );
    const plan = await this.taxes.planDocument(tenant, {
      docKind: 'purchase',
      date: dto.purchaseDate,
      currency: baseCurrency,
      items: amounts.map((amount, i) => ({ amount, taxCodeId: taxIds[i] })),
      partyId: dto.partyId,
      priceInclusive: false,
      branchId: dto.branchId,
    });
    const sum = (xs: bigint[]) => xs.reduce((s, x) => s + x, 0n);
    const subtotal = sum(plan ? plan.itemAmounts : amounts);
    const tax = sum(plan ? plan.ledgerLines.map((l) => l.minor) : []);
    return {
      currency: baseCurrency,
      lines: amounts.map((a, i) => ({
        lineNo: i + 1,
        amountMinor: a.toString(),
      })),
      taxCodeIds: taxIds.map((id) => id ?? null),
      subtotalMinor: subtotal.toString(),
      taxMinor: tax.toString(),
      totalMinor: (subtotal + tax).toString(),
    };
  }

  async list(tenant: TenantContext, q: BranchListQueryDto) {
    const scope = await this.access.scope(tenant);
    const chosen = q.branchId
      ? inBranches(retailPurchase.branchId, [q.branchId])
      : [];
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const page = await listAndCount(db, retailPurchase, q, LIST, [
        ...inBranches(retailPurchase.branchId, scope),
        ...chosen,
      ]);
      const back = await returnedMinor(
        db,
        page.rows.map((r) => r.id),
      );
      const done = await fullyReturned(
        db,
        'purchase',
        page.rows.map((r) => r.id),
      );
      return {
        ...page,
        rows: page.rows.map((r) => ({
          ...purchaseToApi(r),
          returnedMinor: (back.get(r.id) ?? 0n).toString(),
          fullyReturned: done.has(r.id),
        })),
      };
    });
  }

  async get(tenant: TenantContext, id: string) {
    const purchase = await this.getPurchase(tenant, id);
    return {
      ...purchase,
      taxLines: await this.taxes.linesOf(tenant, purchase.voucherId),
    };
  }

  private async getPurchase(tenant: TenantContext, id: string) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [p] = await db
        .select()
        .from(retailPurchase)
        .where(eq(retailPurchase.id, id));
      assertFound(p, 'Purchase');
      assertVisible(scope, p.branchId, 'Purchase');
      const lines = await db
        .select()
        .from(retailPurchaseLine)
        .where(eq(retailPurchaseLine.purchaseId, id))
        .orderBy(asc(retailPurchaseLine.lineNo));
      const facts = await this.stock.itemFacts(
        db,
        lines.map((l) => l.itemId),
      );
      return {
        ...purchaseToApi(p),
        lines: lines.map((l) => ({
          id: l.id,
          lineNo: l.lineNo,
          itemId: l.itemId,
          sku: facts.get(l.itemId)?.sku ?? '',
          item: facts.get(l.itemId)?.name ?? '',
          tracking: facts.get(l.itemId)?.tracking ?? 'none',
          quantity: l.quantity,
          receivedQuantity: l.receivedQuantity,
          unitCostMinor: l.unitCostMinor.toString(),
          discountMinor: l.discountMinor.toString(),
          taxCodeId: l.taxCodeId,
          amountMinor: l.amountMinor.toString(),
        })),
      };
    });
  }
}
