import { Injectable } from '@nestjs/common';
import { and, desc, eq, lte } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { CreateRuleDto } from './dto/people.dto';
import { hrRule } from './entities/hr';
import {
  FORMAT_PRESETS,
  PRESET_EFFECTIVE_FROM,
  THRESHOLD_PRESETS,
  type FormatRule,
} from './rules/presets';

/** Dated HR rule data: identifier formats and statutory thresholds. Presets install once, unverified. */
@Injectable()
export class RulesService {
  constructor(private readonly tenantDb: TenantDbService) {}

  async ensurePresets(db: NodePgDatabase) {
    const rows = [
      ...Object.entries(FORMAT_PRESETS).map(([key, value]) => ({
        kind: 'format',
        key,
        value,
      })),
      ...Object.entries(THRESHOLD_PRESETS).map(([key, value]) => ({
        kind: 'threshold',
        key,
        value,
      })),
    ].map((r) => ({
      ...r,
      effectiveFrom: PRESET_EFFECTIVE_FROM,
      verified: false,
      source: 'planning default',
    }));
    await db.insert(hrRule).values(rows).onConflictDoNothing();
  }

  /** The rule in force on `date`. */
  async inForce(db: NodePgDatabase, kind: string, key: string, date: string) {
    await this.ensurePresets(db);
    const [row] = await db
      .select()
      .from(hrRule)
      .where(
        and(
          eq(hrRule.kind, kind),
          eq(hrRule.key, key),
          lte(hrRule.effectiveFrom, date),
        ),
      )
      .orderBy(desc(hrRule.effectiveFrom))
      .limit(1);
    return row;
  }

  async formatFor(db: NodePgDatabase, key: string, date: string) {
    const row = await this.inForce(db, 'format', key, date);
    return row?.value as FormatRule | undefined;
  }

  list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.ensurePresets(db);
      return db
        .select()
        .from(hrRule)
        .orderBy(hrRule.kind, hrRule.key, desc(hrRule.effectiveFrom));
    });
  }

  create(tenant: TenantContext, dto: CreateRuleDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .insert(hrRule)
        .values({ ...dto, verified: dto.verified ?? false })
        .returning();
      return row;
    });
  }
}
