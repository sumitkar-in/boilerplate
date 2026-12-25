import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { and, eq, gte, lte, ne, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  reportConfig,
  type ReportConfig,
} from '../../core/config/report.config';
import { TenantDbService } from '../../core/database/tenant-db.service';
import {
  BranchAccessService,
  BranchesService,
  type BranchScope,
} from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { hasPermission } from '../../core/rbac/permissions';
import {
  AccountingSettingsService,
  PartyExtrasService,
  TaxService,
} from '../accounting';
import { StockService } from '../inventory';
import { inBranches } from './branch';
import {
  group,
  periodKey,
  PERIODS,
  type Fact,
  type Period,
} from './domain/report';
import { showQty } from './domain/retail';
import {
  REPORT_GROUPS,
  type ReportDefinitionDto,
  type ReportKind,
  type ReportQueryDto,
} from './dto/report.dto';
import {
  EXCHANGE_KIND,
  retailBill,
  retailBillPayment,
  retailPaymentMode,
  retailReturn,
  retailReturnPayment,
} from './entities/retail';
import { retailAdvance } from './entities/billing';
import { ReportFactsService, type Line } from './report-facts.service';

export type Column = { key: string; type: 'text' | 'money' | 'qty' | 'int' };
export type Table = {
  currency: string;
  columns: Column[];
  rows: Array<Record<string, string>>;
  totals: Record<string, string>;
};

const DAY_MS = 86_400_000;

const signedQty = (q: bigint) => (q < 0n ? `-${showQty(-q)}` : showQty(q));

/** Adds up a column as the reader sees it. */
function totalled(columns: Column[], rows: Table['rows']) {
  const totals: Record<string, string> = {};
  for (const c of columns)
    if (c.type === 'money')
      totals[c.key] = rows
        .reduce((s, r) => s + BigInt(r[c.key]), 0n)
        .toString();
  return totals;
}

const isPeriod = (key: string) => (PERIODS as readonly string[]).includes(key);

/** Sales, purchase, payment and tax reports: one table shape for the screen and every export. */
@Injectable()
export class ReportTablesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly accounting: AccountingSettingsService,
    private readonly parties: PartyExtrasService,
    private readonly branches: BranchesService,
    private readonly taxes: TaxService,
    private readonly stock: StockService,
    private readonly facts: ReportFactsService,
    @Inject(reportConfig.KEY) private readonly limits: ReportConfig,
  ) {}

  /** The groups a request asks for, refused when the report cannot be grouped that way. */
  groupsOf(q: ReportDefinitionDto): string[] {
    const allowed: readonly string[] = REPORT_GROUPS[q.kind];
    const by = q.groupBy ? q.groupBy.split(',') : [allowed[0]];
    const bad = by.find((g) => !allowed.includes(g));
    if (bad)
      throw new BadRequestException(
        `A ${q.kind} report cannot be grouped by ${bad}`,
      );
    if (by.length > this.limits.maxGroups || new Set(by).size !== by.length)
      throw new BadRequestException(
        `Group by at most ${this.limits.maxGroups} different things`,
      );
    return by;
  }

  /** What a report shows that the reader's rights do not cover is refused here. */
  private permit(tenant: TenantContext, kind: ReportKind) {
    const needed = {
      purchases: 'retail:purchases:read',
      tax: 'accounting:tax-lines:read',
    }[kind as 'purchases' | 'tax'];
    if (needed && !hasPermission(tenant.permissions, needed))
      throw new ForbiddenException(`This report needs ${needed}`);
  }

  async table(tenant: TenantContext, q: ReportQueryDto): Promise<Table> {
    const days = (Date.parse(q.to) - Date.parse(q.from)) / DAY_MS;
    if (days < 0)
      throw new BadRequestException('The range ends before it starts');
    if (days > this.limits.maxDays)
      throw new BadRequestException(
        `A report covers at most ${this.limits.maxDays} days`,
      );
    this.permit(tenant, q.kind);
    const by = this.groupsOf(q);
    const { baseCurrency } = await this.accounting.get(tenant);
    if (!baseCurrency)
      throw new ConflictException('Set the base currency first');
    const allowed = await this.access.scope(tenant);
    // A chosen branch narrows what the reader may see; it never widens it.
    const scope: BranchScope = !q.branchId
      ? allowed
      : allowed === null || allowed.includes(q.branchId)
        ? [q.branchId]
        : [];
    if (q.kind === 'payments')
      return this.payments(tenant, scope, q, baseCurrency);
    if (q.kind === 'tax') return this.tax(tenant, scope, q, baseCurrency);
    return this.lines(tenant, scope, q, by, baseCurrency);
  }

  private async lines(
    tenant: TenantContext,
    scope: BranchScope,
    q: ReportQueryDto,
    by: string[],
    currency: string,
  ): Promise<Table> {
    const branchNames = by.includes('branch')
      ? await this.branchNames(tenant)
      : new Map<string, string>();
    const grouped = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const lines =
        q.kind === 'sales'
          ? await this.facts.sales(db, scope, q.from, q.to)
          : await this.facts.purchases(db, scope, q.from, q.to);
      const keys: Array<{
        keyOf: (l: Line) => string;
        names: Map<string, string>;
      }> = [];
      for (const g of by) keys.push(await this.keys(db, g, lines, branchNames));
      return group(
        lines.map((l): Fact => ({
          ...l,
          key: JSON.stringify(keys.map((k) => k.keyOf(l))),
        })),
      ).map((g) => ({
        ...g,
        names: (JSON.parse(g.key) as string[]).map(
          (id, i) => keys[i].names.get(id) ?? id,
        ),
      }));
    });

    // Cost and margin show what the business paid: only for those who approve.
    const margins =
      q.kind === 'sales' &&
      hasPermission(tenant.permissions, 'retail:bills:approve');
    const offered: Column[] = [
      { key: 'documents', type: 'int' },
      ...(by.includes('product')
        ? [{ key: 'quantity', type: 'qty' } as const]
        : []),
      { key: 'net', type: 'money' },
      { key: 'tax', type: 'money' },
      { key: 'total', type: 'money' },
      ...(margins
        ? ([
            { key: 'cost', type: 'money' },
            { key: 'margin', type: 'money' },
          ] as const)
        : []),
    ];
    const wanted = q.measures?.split(',');
    const columns: Column[] = [
      ...by.map((key): Column => ({ key, type: 'text' })),
      ...offered.filter((c) => !wanted || wanted.includes(c.key)),
    ];
    const match = q.match?.trim().toLowerCase();
    const rows = grouped
      .filter(
        (g) => !match || g.names.some((n) => n.toLowerCase().includes(match)),
      )
      .sort((x, y) =>
        isPeriod(by[0])
          ? x.names.join('\u0000').localeCompare(y.names.join('\u0000'))
          : Number(y.net + y.tax - (x.net + x.tax)),
      )
      .map((g) => {
        const all: Record<string, string> = {
          ...Object.fromEntries(by.map((key, i) => [key, g.names[i]])),
          documents: String(g.documents),
          quantity: signedQty(g.quantity),
          net: g.net.toString(),
          tax: g.tax.toString(),
          total: (g.net + g.tax).toString(),
          cost: g.cost.toString(),
          margin: (g.net - g.cost).toString(),
        };
        // Only the shown columns leave the server.
        return Object.fromEntries(columns.map((c) => [c.key, all[c.key]]));
      });
    return { currency, columns, rows, totals: totalled(columns, rows) };
  }

  private async tax(
    tenant: TenantContext,
    scope: BranchScope,
    q: ReportQueryDto,
    currency: string,
  ): Promise<Table> {
    const columns: Column[] = [
      { key: 'direction', type: 'text' },
      { key: 'component', type: 'text' },
      { key: 'rate', type: 'text' },
      { key: 'net', type: 'money' },
      { key: 'tax', type: 'money' },
    ];
    const found = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.taxes.collected(db, q.from, q.to, scope),
    );
    const rows = found.map((r) => ({
      direction:
        r.direction === 'output' ? 'Collected on sales' : 'Paid on purchases',
      component: r.component.toUpperCase(),
      rate: `${r.rateBp / 100}%`,
      net: r.base,
      tax: r.amount,
    }));
    // Tax collected and tax paid are different money: neither adds to the other.
    return { currency, columns, rows, totals: {} };
  }

  /** How a line is grouped, and the names the group keys stand for. */
  private async keys(
    db: NodePgDatabase,
    by: string,
    lines: Line[],
    branchNames: Map<string, string>,
  ) {
    const none: Array<[string, string]> = [['', '-']];
    if (isPeriod(by))
      return {
        keyOf: (l: Line) => periodKey(l.date, by as Period),
        names: new Map<string, string>(),
      };
    if (by === 'branch')
      return {
        keyOf: (l: Line) => l.branchId ?? '',
        names: new Map([...none, ...branchNames]),
      };
    if (by === 'customer' || by === 'supplier') {
      const names = await this.parties.namesOf(db, [
        ...new Set(lines.flatMap((l) => l.partyId ?? [])),
      ]);
      return {
        keyOf: (l: Line) => l.partyId ?? '',
        names: new Map([...none, ...names]),
      };
    }
    const items = await this.stock.itemFacts(db, [
      ...new Set(lines.map((l) => l.itemId)),
    ]);
    if (by === 'product')
      return {
        keyOf: (l: Line) => l.itemId,
        names: new Map(
          [...items.values()].map((i) => [i.id, `${i.sku} ${i.name}`]),
        ),
      };
    const categories = await this.stock.categoryNames(db, [
      ...new Set([...items.values()].flatMap((i) => i.categoryId ?? [])),
    ]);
    return {
      keyOf: (l: Line) => items.get(l.itemId)?.categoryId ?? '',
      names: new Map([...none, ...categories]),
    };
  }

  /** The branches the reader may narrow a report to. */
  async myBranches(tenant: TenantContext) {
    const scope = await this.access.scope(tenant);
    return Array.from(await this.branchNames(tenant), ([id, name]) => ({
      id,
      name,
    })).filter((b) => scope === null || scope.includes(b.id));
  }

  async branchNames(tenant: TenantContext) {
    const page = await this.branches.findAll(tenant, {
      limit: this.limits.branchLimit,
    });
    const rows = page.rows as Array<{ id: string; name: string }>;
    return new Map(rows.map((r) => [r.id, r.name]));
  }

  /** Money in and handed back per payment mode. Advances are counted on the day they were taken. */
  private async payments(
    tenant: TenantContext,
    scope: BranchScope,
    q: ReportQueryDto,
    currency: string,
  ): Promise<Table> {
    const columns: Column[] = [
      { key: 'mode', type: 'text' },
      { key: 'received', type: 'money' },
      { key: 'refunded', type: 'money' },
      { key: 'net', type: 'money' },
    ];
    const rows = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const mine = inBranches(retailBill.branchId, scope);
      const total = sql<string>`coalesce(sum(${retailBillPayment.amountMinor}), 0)::text`;
      const bills = (
        dated: typeof retailBill.billDate | typeof retailBill.returnedOn,
      ) =>
        db
          .select({ modeId: retailBillPayment.modeId, amount: total })
          .from(retailBillPayment)
          .innerJoin(retailBill, eq(retailBill.id, retailBillPayment.billId))
          .where(and(gte(dated, q.from), lte(dated, q.to), ...mine))
          .groupBy(retailBillPayment.modeId);
      const received = await bills(retailBill.billDate);
      // A bill taken back whole hands back what was paid on it.
      const reversed = await bills(retailBill.returnedOn);
      const refunds = await db
        .select({
          modeId: retailReturnPayment.modeId,
          amount: sql<string>`coalesce(sum(${retailReturnPayment.amountMinor}), 0)::text`,
        })
        .from(retailReturnPayment)
        .innerJoin(
          retailReturn,
          eq(retailReturn.id, retailReturnPayment.returnId),
        )
        .innerJoin(retailBill, eq(retailBill.id, retailReturn.sourceId))
        .where(
          and(
            gte(retailReturn.returnDate, q.from),
            lte(retailReturn.returnDate, q.to),
            ...mine,
          ),
        )
        .groupBy(retailReturnPayment.modeId);
      const advances = await db
        .select({
          modeId: retailAdvance.modeId,
          amount: sql<string>`coalesce(sum(${retailAdvance.amountMinor}), 0)::text`,
        })
        .from(retailAdvance)
        .where(
          and(
            gte(retailAdvance.advanceDate, q.from),
            lte(retailAdvance.advanceDate, q.to),
            ...inBranches(retailAdvance.branchId, scope),
          ),
        )
        .groupBy(retailAdvance.modeId);
      const modes = await db
        .select({ id: retailPaymentMode.id, name: retailPaymentMode.name })
        .from(retailPaymentMode)
        .where(ne(retailPaymentMode.kind, EXCHANGE_KIND));
      const sum = (
        list: Array<{ modeId: string; amount: string }>,
        id: string,
      ) =>
        list
          .filter((r) => r.modeId === id)
          .reduce((s, r) => s + BigInt(r.amount), 0n);
      return modes.flatMap((m) => {
        const inward = sum(received, m.id) + sum(advances, m.id);
        const outward = sum(reversed, m.id) + sum(refunds, m.id);
        if (inward === 0n && outward === 0n) return [];
        return [
          {
            mode: m.name,
            received: inward.toString(),
            refunded: outward.toString(),
            net: (inward - outward).toString(),
          },
        ];
      });
    });
    return { currency, columns, rows, totals: totalled(columns, rows) };
  }
}
