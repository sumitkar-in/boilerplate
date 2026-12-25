import { retailGatewayAccount } from './entities/payment';
import { BadRequestException, Injectable } from '@nestjs/common';
import { inArray, ne, and, asc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { BranchAccessService } from '../../core/org';
import { inBranches } from './branch';
import { AccountingSettingsService } from '../accounting';
import { StockService } from '../inventory';
import type {
  CreatePaymentModeDto,
  UpdatePaymentModeDto,
  UpdateRetailSettingsDto,
} from './dto/retail.dto';
import { logoFromDataUrl } from '../../core/pdf';
import {
  retailBill,
  retailBillPayment,
  EXCHANGE_KIND,
  retailPaymentMode,
  retailReturn,
  retailReturnPayment,
  retailSettings,
} from './entities/retail';
import { retailAdvance } from './entities/billing';

/** Names of the ledgers made for the defaults; their groups come from the default chart. */
const DEFAULT_LEDGERS = {
  sales: { code: 'RETAIL-SALES', name: 'Retail sales' },
};
const DEFAULT_MODES = [
  {
    code: 'CASH',
    kind: 'cash' as const,
    name: 'Cash',
    group: 'cash',
    ledgerCode: 'RETAIL-CASH',
    ledgerName: 'Cash at counter',
  },
  {
    code: 'CARD',
    kind: 'card' as const,
    name: 'Card or UPI',
    group: 'bank',
    ledgerCode: 'RETAIL-BANK',
    ledgerName: 'Card and UPI receipts',
  },
];

function assertUpi(m: {
  kind?: string;
  upiVpa?: string | null;
  upiPayeeName?: string | null;
}) {
  if (!m.upiVpa) return;
  if (m.kind !== 'upi')
    throw new BadRequestException('Only a UPI payment mode can have a UPI ID');
  if (!m.upiPayeeName?.trim())
    throw new BadRequestException('Enter the name payers will see');
}

/** Money columns are bigint, which JSON cannot carry. */
const toApi = (r: typeof retailSettings.$inferSelect) => ({
  ...r,
  approvalAboveMinor: r.approvalAboveMinor?.toString() ?? null,
  loyaltyEarnPerMinor: r.loyaltyEarnPerMinor.toString(),
  loyaltyPointValueMinor: r.loyaltyPointValueMinor.toString(),
});

@Injectable()
export class RetailSettingsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly accounting: AccountingSettingsService,
    private readonly stock: StockService,
    private readonly access: BranchAccessService,
  ) {}

  /**
   * The one settings row, created on first use so its defaults come from the table, not from code. Anything the
   * counter needs and the tenant has not chosen gets a default the first time: the sales ledger, the default
   * warehouse and two payment modes (cash, and card or UPI into the bank), each with a ledger made under the
   * default chart's own group. A tenant without the default chart keeps the "not set" refusals.
   */
  async read(db: NodePgDatabase) {
    await db.insert(retailSettings).values({}).onConflictDoNothing();
    let [row] = await db.select().from(retailSettings);
    const patch: Partial<typeof retailSettings.$inferInsert> = {};
    if (!row.salesLedgerId) {
      const id = await this.accounting.ensureLedger(db, {
        group: 'sales',
        code: DEFAULT_LEDGERS.sales.code,
        name: DEFAULT_LEDGERS.sales.name,
        nature: 'income',
      });
      if (id) patch.salesLedgerId = id;
    }
    if (!row.defaultWarehouseId) {
      const id = await this.stock.defaultWarehouseId(db);
      if (id) patch.defaultWarehouseId = id;
    }
    if (Object.keys(patch).length > 0) {
      [row] = await db
        .update(retailSettings)
        .set(patch)
        .where(eq(retailSettings.id, true))
        .returning();
    }
    return row;
  }

  /** The payment modes, with cash and card or UPI made on first use when the tenant has none. */
  private async modes(db: NodePgDatabase) {
    const existing = await db
      .select()
      .from(retailPaymentMode)
      .orderBy(asc(retailPaymentMode.name));
    const own = existing.filter((m) => m.kind !== EXCHANGE_KIND);
    if (own.length > 0) return own;
    for (const m of DEFAULT_MODES) {
      const ledgerId = await this.accounting.ensureLedger(db, {
        group: m.group,
        code: m.ledgerCode,
        name: m.ledgerName,
        nature: 'asset',
      });
      if (ledgerId)
        await db
          .insert(retailPaymentMode)
          .values({ code: m.code, name: m.name, kind: m.kind, ledgerId })
          .onConflictDoNothing();
    }
    return db
      .select()
      .from(retailPaymentMode)
      .where(ne(retailPaymentMode.kind, EXCHANGE_KIND))
      .orderBy(asc(retailPaymentMode.name));
  }

  get(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) =>
      toApi(await this.read(db)),
    );
  }

  update(tenant: TenantContext, dto: UpdateRetailSettingsDto) {
    // Checked by its bytes, so nothing but a picture is ever stored or drawn.
    if (
      dto.signatureImage &&
      !logoFromDataUrl(dto.signatureImage, dto.signatureImage.length)
    )
      throw new BadRequestException(
        'The signature must be a PNG or JPEG image',
      );
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.read(db);
      await db
        .update(retailSettings)
        .set({
          ...dto,
          approvalAboveMinor:
            typeof dto.approvalAboveMinor === 'string'
              ? BigInt(dto.approvalAboveMinor)
              : dto.approvalAboveMinor,
          loyaltyEarnPerMinor:
            dto.loyaltyEarnPerMinor === undefined
              ? undefined
              : BigInt(dto.loyaltyEarnPerMinor),
          loyaltyPointValueMinor:
            dto.loyaltyPointValueMinor === undefined
              ? undefined
              : BigInt(dto.loyaltyPointValueMinor),
          updatedAt: new Date(),
        })
        .where(eq(retailSettings.id, true));
      return toApi(await this.read(db));
    });
  }

  listModes(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) => this.modes(db));
  }

  createMode(tenant: TenantContext, dto: CreatePaymentModeDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      assertUpi(dto);
      const [row] = await db.insert(retailPaymentMode).values(dto).returning();
      return row;
    });
  }

  updateMode(tenant: TenantContext, id: string, dto: UpdatePaymentModeDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [now] = await db
        .select()
        .from(retailPaymentMode)
        .where(eq(retailPaymentMode.id, id));
      assertFound(now, 'Payment mode');
      if (now.kind === EXCHANGE_KIND)
        throw new BadRequestException('This mode belongs to the system');
      assertUpi({ ...now, ...dto });
      if (dto.kind === 'cash') {
        const [linked] = await db
          .select({ provider: retailGatewayAccount.provider })
          .from(retailGatewayAccount)
          .where(eq(retailGatewayAccount.modeId, id));
        if (linked)
          throw new BadRequestException(
            'A payment provider records its money in this mode: it cannot be cash',
          );
      }
      const [row] = await db
        .update(retailPaymentMode)
        .set({ ...dto, updatedAt: new Date() })
        .where(eq(retailPaymentMode.id, id))
        .returning();
      return row;
    });
  }

  /** One day at the counter: bills and returns, sales and tax, and how the money came in. */
  async dayReport(tenant: TenantContext, date: string) {
    const { baseCurrency } = await this.accounting.get(tenant);
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const mine = and(...inBranches(retailBill.branchId, scope));
      const mineReturned = and(
        ...inBranches(retailBill.branchId, scope).map((condition) =>
          inArray(
            retailReturn.sourceId,
            db.select({ id: retailBill.id }).from(retailBill).where(condition),
          ),
        ),
      );
      const [sales] = await db
        .select({
          bills: sql<number>`count(*) filter (where ${retailBill.status} = 'posted')::int`,
          returns: sql<number>`count(*) filter (where ${retailBill.status} = 'returned')::int`,
          subtotal: sql<string>`coalesce(sum(${retailBill.subtotalMinor}) filter (where ${retailBill.status} = 'posted'), 0)::text`,
          tax: sql<string>`coalesce(sum(${retailBill.taxMinor}) filter (where ${retailBill.status} = 'posted'), 0)::text`,
          total: sql<string>`coalesce(sum(${retailBill.totalMinor}) filter (where ${retailBill.status} = 'posted'), 0)::text`,
        })
        .from(retailBill)
        .where(and(eq(retailBill.billDate, date), mine));
      // Whole-bill returns are on the bill; item returns are their own documents.
      const [returned] = await db
        .select({
          total: sql<string>`coalesce(sum(${retailBill.totalMinor}), 0)::text`,
        })
        .from(retailBill)
        .where(and(eq(retailBill.returnedOn, date), mine));
      const [items] = await db
        .select({
          count: sql<number>`count(*)::int`,
          total: sql<string>`coalesce(sum(${retailReturn.totalMinor}), 0)::text`,
        })
        .from(retailReturn)
        .where(
          and(
            eq(retailReturn.kind, 'sale'),
            eq(retailReturn.returnDate, date),
            mineReturned,
          ),
        );
      const refunds = await db
        .select({
          modeId: retailReturnPayment.modeId,
          amount: sql<string>`sum(${retailReturnPayment.amountMinor})::text`,
        })
        .from(retailReturnPayment)
        .innerJoin(
          retailReturn,
          eq(retailReturn.id, retailReturnPayment.returnId),
        )
        .where(and(eq(retailReturn.returnDate, date), mineReturned))
        .groupBy(retailReturnPayment.modeId);
      const modes = await db
        .select({
          modeId: retailPaymentMode.id,
          code: retailPaymentMode.code,
          name: retailPaymentMode.name,
          amount: sql<string>`coalesce(sum(${retailBillPayment.amountMinor}), 0)::text`,
        })
        .from(retailBillPayment)
        .innerJoin(retailBill, eq(retailBill.id, retailBillPayment.billId))
        .innerJoin(
          retailPaymentMode,
          eq(retailPaymentMode.id, retailBillPayment.modeId),
        )
        .where(
          and(
            sql`${retailBill.billDate} = ${date} and ${retailBill.status} = 'posted'`,
            mine,
          ),
        )
        .groupBy(
          retailPaymentMode.id,
          retailPaymentMode.code,
          retailPaymentMode.name,
        )
        .orderBy(asc(retailPaymentMode.name));
      const back = new Map(refunds.map((r) => [r.modeId, BigInt(r.amount)]));
      // Money taken before a bill is money in on its day too.
      const advances = await db
        .select({
          modeId: retailAdvance.modeId,
          amount: sql<string>`sum(${retailAdvance.amountMinor})::text`,
        })
        .from(retailAdvance)
        .where(
          and(
            eq(retailAdvance.advanceDate, date),
            ...inBranches(retailAdvance.branchId, scope),
          ),
        )
        .groupBy(retailAdvance.modeId);
      const allModes = await db
        .select()
        .from(retailPaymentMode)
        .where(ne(retailPaymentMode.kind, EXCHANGE_KIND));
      const taken = new Map(modes.map((m) => [m.modeId, BigInt(m.amount)]));
      for (const a of advances)
        taken.set(a.modeId, (taken.get(a.modeId) ?? 0n) + BigInt(a.amount));
      return {
        date,
        currency: baseCurrency,
        bills: sales.bills,
        returns: sales.returns + items.count,
        subtotalMinor: sales.subtotal,
        taxMinor: sales.tax,
        totalMinor: sales.total,
        returnedMinor: (
          BigInt(returned.total) + BigInt(items.total)
        ).toString(),
        // Money in less money handed back on the day, per mode.
        byMode: allModes
          .filter((m) => taken.has(m.id) || back.has(m.id))
          .map((m) => ({
            modeId: m.id,
            code: m.code,
            name: m.name,
            amountMinor: (
              (taken.get(m.id) ?? 0n) - (back.get(m.id) ?? 0n)
            ).toString(),
          })),
      };
    });
  }
}
