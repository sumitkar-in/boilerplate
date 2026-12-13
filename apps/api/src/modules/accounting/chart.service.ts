import { Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { AccountNature } from '@boilerplate/contracts';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { buildChartTree } from './domain/group-tree';
import { acGroup } from './entities/group';
import { acLedger } from './entities/ledger';
import { AccountingSettingsService } from './settings.service';
import { CASH_FLOW_PRESET } from './rules/presets/cash-flow-default';
import { CHART_PRESET } from './rules/presets/chart-default';

@Injectable()
export class ChartService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: AccountingSettingsService,
  ) {}

  /** Groups with their child groups and ledgers, ready for a tree view. */
  async tree(tenant: TenantContext) {
    const { groups, ledgers } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => ({
        groups: await db.select().from(acGroup),
        ledgers: await db.select().from(acLedger),
      }),
    );
    return buildChartTree(
      groups.map((g) => ({
        id: g.id,
        name: g.name,
        nature: g.nature as AccountNature,
        parentId: g.parentId,
      })),
      ledgers.map((l) => ({
        id: l.id,
        name: l.name,
        code: l.code,
        nature: l.nature as AccountNature,
        groupId: l.groupId,
        isContra: l.isContra,
        isSystem: l.isSystem,
      })),
    );
  }

  /**
   * Installs the default group-tree chart and its system ledgers. Safe to repeat: groups are matched by
   * template code (or by name under the same parent) and ledgers by code, so existing data is never duplicated.
   */
  seedDefault(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const preset = CHART_PRESET.data;
        const ids = new Map<string, string>();
        let groupsCreated = 0;
        let ledgersCreated = 0;

        for (const g of preset.groups) {
          const parentId = g.parent ? (ids.get(g.parent) ?? null) : null;
          const [byCode] = await tx
            .select({ id: acGroup.id })
            .from(acGroup)
            .where(eq(acGroup.templateCode, g.code));
          const [byName] = byCode
            ? [byCode]
            : await tx
                .select({ id: acGroup.id })
                .from(acGroup)
                .where(
                  and(
                    parentId
                      ? eq(acGroup.parentId, parentId)
                      : isNull(acGroup.parentId),
                    sql`lower(${acGroup.name}) = lower(${g.name})`,
                  ),
                );
          if (byName) {
            ids.set(g.code, byName.id);
            continue;
          }
          const [row] = await tx
            .insert(acGroup)
            .values({
              name: g.name,
              nature: g.nature,
              parentId,
              templateCode: g.code,
              cashFlowClass: CASH_FLOW_PRESET.data[g.code],
            })
            .returning({ id: acGroup.id });
          ids.set(g.code, row.id);
          groupsCreated += 1;
        }

        const ledgerIds = new Map<string, string>();
        for (const l of preset.ledgers) {
          const [exists] = await tx
            .select({ id: acLedger.id })
            .from(acLedger)
            .where(sql`lower(${acLedger.code}) = lower(${l.code})`);
          if (exists) {
            ledgerIds.set(l.code, exists.id);
            continue;
          }
          const [created] = await tx
            .insert(acLedger)
            .values({
              name: l.name,
              code: l.code,
              nature: l.nature,
              groupId: ids.get(l.group) as string,
              isSystem: true,
            })
            .returning({ id: acLedger.id });
          ledgerIds.set(l.code, created.id);
          ledgersCreated += 1;
        }
        await this.settings.seedFromPreset(tx, ids, ledgerIds);
        return {
          template: preset.template,
          verified: CHART_PRESET.verified,
          groupsCreated,
          ledgersCreated,
        };
      }),
    );
  }
}
