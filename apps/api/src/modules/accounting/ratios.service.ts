import { Injectable } from '@nestjs/common';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { financialRatios } from './domain/ratios';
import type { ProfitLossQueryDto } from './dto/report-query.dto';
import { acGroup } from './entities/group';
import { ReportsService } from './reports.service';
import { RATIO_GROUPS } from './rules/presets/ratios';

type Node = { id?: unknown; amountMinor?: unknown; children?: unknown };

/** Ratios taken from the balance sheet at the range's end and the profit and loss over it. */
@Injectable()
export class RatiosService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly reports: ReportsService,
  ) {}

  async ratios(tenant: TenantContext, q: ProfitLossQueryDto) {
    const [sheet, result, groups] = await Promise.all([
      this.reports.balanceSheet(tenant, { asOf: q.to, branchId: q.branchId }),
      this.reports.profitLoss(tenant, q),
      this.tenantDb.withTenantDb(tenant, (db) =>
        db.select({ id: acGroup.id, code: acGroup.templateCode }).from(acGroup),
      ),
    ]);
    const amounts = new Map<string, bigint>();
    const walk = (nodes: Node[]) => {
      for (const n of nodes) {
        amounts.set(n.id as string, BigInt(n.amountMinor as string));
        walk(n.children as Node[]);
      }
    };
    walk([...sheet.assets.groups, ...sheet.liabilities.groups] as Node[]);
    // A group with nothing posted to it is not on the statement: it is zero, not unknown.
    const of = (code: string) => {
      const group = groups.find((g) => g.code === code);
      return group ? (amounts.get(group.id) ?? 0n) : null;
    };
    return {
      from: q.from ?? null,
      to: q.to ?? null,
      ratios: financialRatios({
        currentAssets: of(RATIO_GROUPS.currentAssets),
        currentLiabilities: of(RATIO_GROUPS.currentLiabilities),
        inventory: of(RATIO_GROUPS.inventory),
        liabilities: BigInt(sheet.liabilities.totalMinor),
        equity: BigInt(sheet.equityTotalMinor),
        income: BigInt(result.income.totalMinor),
        profit: BigInt(result.profitMinor),
      }),
    };
  }
}
