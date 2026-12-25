import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, lte } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { Rules } from './domain/engine';
import type { RuleDto } from './dto/payroll.dto';
import { prRulePack } from './entities/payroll';
import { PRESET_EFFECTIVE_FROM, RULE_PRESETS, ptKey } from './rules/presets';
import { PayrollSettingsService } from './payroll-settings.service';

/** A rule row as stored in a run's snapshot. */
export interface SnapshotRule {
  key: string;
  value: unknown;
  effectiveFrom: string;
  verified: boolean;
}

@Injectable()
export class PayrollRulesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: PayrollSettingsService,
  ) {}

  list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(prRulePack)
        .orderBy(asc(prRulePack.key), desc(prRulePack.effectiveFrom)),
    );
  }

  /** Planning defaults, installed once. Never overwrites a rule the tenant already holds. */
  install(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const s = await this.settings.read(db);
      const added = await db
        .insert(prRulePack)
        .values(
          RULE_PRESETS.map((r) => ({
            pack: s.rulePack,
            key: r.key,
            value: r.value,
            effectiveFrom: PRESET_EFFECTIVE_FROM,
            verified: false,
            source: r.source,
          })),
        )
        .onConflictDoNothing()
        .returning({ id: prRulePack.id });
      return { installed: added.length };
    });
  }

  /** A newer row with a later effective date replaces a rule from that date; the old row stays for earlier months. */
  add(tenant: TenantContext, dto: RuleDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const s = await this.settings.read(db);
      const [row] = await db
        .insert(prRulePack)
        .values({
          pack: s.rulePack,
          key: dto.key.startsWith('pt.') ? ptKey(dto.key.slice(3)) : dto.key,
          value: dto.value,
          effectiveFrom: dto.effectiveFrom,
          verified: dto.verified ?? false,
          source: dto.source,
        })
        .returning();
      return row;
    });
  }

  /** The rules in force for a month: the latest row per key not later than the month's last day. */
  async inForce(
    db: NodePgDatabase,
    pack: string,
    lastDay: string,
    ptState: string,
  ): Promise<{ rules: Rules; snapshot: SnapshotRule[] }> {
    const rows = await db
      .select()
      .from(prRulePack)
      .where(
        and(eq(prRulePack.pack, pack), lte(prRulePack.effectiveFrom, lastDay)),
      )
      .orderBy(desc(prRulePack.effectiveFrom));
    const latest = new Map<string, (typeof rows)[number]>();
    for (const r of rows) if (!latest.has(r.key)) latest.set(r.key, r);
    const val = <T>(key: string) => latest.get(key)?.value as T | undefined;
    const ptRow = latest.get(ptKey(ptState));
    const used = [...latest.values()].filter(
      (r) => !r.key.startsWith('pt.') || r.key === ptKey(ptState),
    );
    return {
      rules: {
        pf: val('pf'),
        eps: val('eps'),
        esi: val('esi'),
        pt: ptRow?.value as Rules['pt'],
        lwf: val('lwf'),
        bonus: val('bonus'),
        gratuity: val('gratuity'),
        gratuityExit: val('gratuity_exit'),
        settlementDeadline: val('settlement_deadline'),
        esiPeriod: val('esi_period'),
        tds: val('tds'),
        overtime: val('overtime'),
        encashment: val('leave_encashment'),
        shiftAllowance: val('shift_allowance'),
      },
      snapshot: used.map((r) => ({
        key: r.key,
        value: r.value,
        effectiveFrom: r.effectiveFrom,
        verified: r.verified,
      })),
    };
  }
}
