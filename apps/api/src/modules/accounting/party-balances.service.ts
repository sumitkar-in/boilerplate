import { BadRequestException, Injectable } from '@nestjs/common';
import type { PartySide } from '@boilerplate/contracts';
import { sql, type SQL } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { voucherBranchFilter } from './branch-sql';
import {
  AgeingError,
  bucketIndex,
  bucketLabels,
  daysBetween,
  parseEdges,
} from './domain/ageing';
import type { PartyBalanceQueryDto } from './dto/party-balance-query.dto';
import { acSettings } from './entities/voucher';
import { openBillRows, partyBalanceRows } from './party-balances.query';
import { AccountingSettingsService } from './settings.service';

const BALANCE_AMOUNTS = [
  'bills',
  'overdue',
  'unapplied',
  'other',
  'balance',
] as const;
const BILL_AMOUNTS = ['amount', 'outstanding', 'compared'] as const;

export type PartyBalanceRow = Record<
  (typeof BALANCE_AMOUNTS)[number],
  string
> & {
  partyId: string;
  partyCode: string;
  partyName: string;
  ledgerId: string;
  oldestDueDate: string | null;
};

export type OpenBillRow = {
  billId: string;
  voucherId: string;
  billNo: string;
  billDate: string;
  dueDate: string;
  currency: string;
  partyId: string;
  partyCode: string;
  partyName: string;
  amount: string;
  outstanding: string;
  compared: string | null;
};

/** What customers owe and suppliers are owed on a date, by party and by bill, from what was posted. */
@Injectable()
export class PartyBalancesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly settings: AccountingSettingsService,
    private readonly clock: TenantClock,
  ) {}

  async parties(
    tenant: TenantContext,
    side: PartySide,
    q: PartyBalanceQueryDto,
  ) {
    const asOf = q.asOf ?? (await this.clock.today(tenant));
    const page = await this.page<PartyBalanceRow>(
      tenant,
      partyBalanceRows(await this.filter(tenant, side, asOf, q)),
      sql`r."partyCode", r."partyId"`,
      BALANCE_AMOUNTS,
      q,
    );
    const [settings] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select({ currency: acSettings.baseCurrency }).from(acSettings),
    );
    // Balances are in the books' own currency.
    return { asOf, currency: settings?.currency ?? null, ...page };
  }

  async bills(tenant: TenantContext, side: PartySide, q: PartyBalanceQueryDto) {
    const asOf = q.asOf ?? (await this.clock.today(tenant));
    const own = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.settings.ageingEdges(db),
    );
    let edges: number[];
    try {
      edges = parseEdges(undefined, own ?? undefined);
    } catch (e) {
      if (e instanceof AgeingError) throw new BadRequestException(e.message);
      throw e;
    }
    const page = await this.page<OpenBillRow>(
      tenant,
      openBillRows({
        ...(await this.filter(tenant, side, asOf, q)),
        compareTo: q.compareTo,
      }),
      sql`r."dueDate", r."billNo", r."billId"`,
      BILL_AMOUNTS,
      q,
    );
    const labels = bucketLabels(edges);
    return {
      asOf,
      compareTo: q.compareTo ?? null,
      ...page,
      rows: page.rows.map((r) => ({
        ...r,
        overdueDays: Math.max(0, daysBetween(r.dueDate, asOf)),
        bucket: labels[bucketIndex(r.dueDate, asOf, edges)],
      })),
    };
  }

  private async filter(
    tenant: TenantContext,
    side: PartySide,
    asOf: string,
    q: PartyBalanceQueryDto,
  ) {
    return {
      side,
      asOf,
      partyId: q.partyId,
      search: q.search,
      branch: voucherBranchFilter(await this.access.scope(tenant), q.branchId),
    };
  }

  private async page<T extends Record<string, unknown>>(
    tenant: TenantContext,
    rows: SQL,
    order: SQL,
    amounts: readonly string[],
    q: { limit?: number; offset?: number },
  ) {
    const limit = q.limit ?? 50;
    const offset = q.offset ?? 0;
    const totals = sql.join(
      amounts.map(
        (a) =>
          sql`COALESCE(sum(r.${sql.identifier(a)}), 0)::text AS ${sql.identifier(a)}`,
      ),
      sql`, `,
    );
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const found = await db.execute<T>(
        sql`SELECT * FROM (${rows}) r ORDER BY ${order} LIMIT ${limit} OFFSET ${offset}`,
      );
      const summed = await db.execute<Record<string, string | number>>(
        sql`SELECT count(*)::int AS "count", ${totals} FROM (${rows}) r`,
      );
      const { count, ...sums } = summed.rows[0];
      return {
        rows: found.rows,
        total: Number(count),
        limit,
        offset,
        totals: sums as Record<string, string>,
      };
    });
  }
}
