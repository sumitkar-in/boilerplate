import { PAYROLL_WAGE_CATEGORIES } from '@boilerplate/contracts';
import { BadRequestException } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, lte, lt } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { Rules } from './domain/engine';
import { ptSlabError } from './domain/pt-slabs';
import type { RuleDto } from './dto/payroll.dto';
import { prRulePack } from './entities/payroll';
import {
  MIN_WAGE,
  PRESET_EFFECTIVE_FROM,
  RULE_PRESETS,
  minWageKey,
  ptKey,
} from './rules/presets';
import { PayrollSettingsService } from './payroll-settings.service';

/** A rule row as stored in a run's snapshot. */
export interface SnapshotRule {
  key: string;
  value: unknown;
  effectiveFrom: string;
  verified: boolean;
}

/** A copy of `held` with only the named fields taken from `next`; a dot goes one level down. */
export function mergeChanges(held: unknown, next: unknown, paths: string[]) {
  const out = structuredClone(held) as Record<string, unknown>;
  for (const path of paths) {
    const keys = path.split('.');
    let to = out;
    let from = next as Record<string, unknown>;
    for (const k of keys.slice(0, -1)) {
      to = (to[k] ??= {}) as Record<string, unknown>;
      from = from[k] as Record<string, unknown>;
    }
    const last = keys.at(-1)!;
    to[last] = from[last];
  }
  return out;
}

/** Refused here rather than in the middle of a month's run. */
function assertShiftAllowance(value: unknown) {
  const rates = (value as { perDayMinor?: unknown } | null)?.perDayMinor;
  const valid =
    !!rates &&
    typeof rates === 'object' &&
    Object.values(rates).every((r) => typeof r === 'string' && /^\d+$/.test(r));
  if (!valid)
    throw new BadRequestException(
      'A shift allowance is a whole number of minor units for each shift',
    );
}

const RATE_BASES = ['monthlyMinor', 'dailyMinor', 'hourlyMinor'];
const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);

/** A mistyped category or basis would later read as "not entered", so it is refused here. */
function assertMinimumWage(key: string, value: unknown) {
  const rates = (value as { rates?: unknown } | null)?.rates;
  const valid =
    key.length > MIN_WAGE.length &&
    isObject(rates) &&
    Object.keys(rates).length > 0 &&
    Object.entries(rates).every(
      ([category, rate]) =>
        (PAYROLL_WAGE_CATEGORIES as readonly string[]).includes(category) &&
        isObject(rate) &&
        Object.entries(rate).every(
          ([basis, v]) =>
            RATE_BASES.includes(basis) &&
            typeof v === 'string' &&
            /^\d+$/.test(v),
        ),
    );
  if (!valid)
    throw new BadRequestException(
      'A minimum wage rule is keyed min_wage.<STATE> with { rates: { <category>: { monthlyMinor?, dailyMinor?, hourlyMinor? } } }',
    );
}

/** Rules that differ by state are keyed `<kind>.<STATE>`. */
const stateKey = (key: string) => {
  if (key.startsWith('pt.')) return ptKey(key.slice(3));
  if (key.startsWith(MIN_WAGE)) return minWageKey(key.slice(MIN_WAGE.length));
  return key;
};

const MAX_RATE_BP = 10_000;

const stateOnly = (key: string) =>
  key.startsWith('pt.') || key.startsWith(MIN_WAGE)
    ? key.slice(key.indexOf('.') + 1)
    : null;

function assertCommission(value: unknown) {
  const rate = (value as { rateBp?: unknown } | null)?.rateBp;
  if (!Number.isInteger(rate) || (rate as number) < 0)
    throw new BadRequestException('A commission rule is { rateBp }');
  if ((rate as number) > MAX_RATE_BP)
    throw new BadRequestException('A commission cannot exceed the sale');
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
      let installed = 0;
      // Oldest first, so a later change starts from the row the tenant holds before it.
      for (const preset of [...RULE_PRESETS].sort((a, b) =>
        (a.effectiveFrom ?? '').localeCompare(b.effectiveFrom ?? ''),
      )) {
        const effectiveFrom = preset.effectiveFrom ?? PRESET_EFFECTIVE_FROM;
        let value = preset.value;
        if (preset.changes) {
          const [held] = await db
            .select()
            .from(prRulePack)
            .where(
              and(
                eq(prRulePack.pack, s.rulePack),
                eq(prRulePack.key, preset.key),
                lt(prRulePack.effectiveFrom, effectiveFrom),
              ),
            )
            .orderBy(desc(prRulePack.effectiveFrom))
            .limit(1);
          value = mergeChanges(
            held?.value ?? preset.value,
            preset.value,
            preset.changes,
          );
        }
        const added = await db
          .insert(prRulePack)
          .values({
            pack: s.rulePack,
            key: preset.key,
            value,
            effectiveFrom,
            verified: false,
            source: preset.source,
          })
          .onConflictDoNothing()
          .returning({ id: prRulePack.id });
        installed += added.length;
      }
      return { installed };
    });
  }

  /** A newer row with a later effective date replaces a rule from that date; the old row stays for earlier months. */
  add(tenant: TenantContext, dto: RuleDto) {
    if (dto.key === 'shift_allowance') assertShiftAllowance(dto.value);
    if (dto.key === 'commission') assertCommission(dto.value);
    if (dto.key.startsWith(MIN_WAGE)) assertMinimumWage(dto.key, dto.value);
    if (dto.key.startsWith('pt.')) {
      const wrong = ptSlabError(dto.value);
      if (wrong) throw new BadRequestException(wrong);
    }
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const s = await this.settings.read(db);
      const [row] = await db
        .insert(prRulePack)
        .values({
          pack: s.rulePack,
          key: stateKey(dto.key),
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
  ): Promise<{
    rules: Rules;
    snapshot: SnapshotRule[];
    outdated: string[];
  }> {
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
    // A ceiling that changed inside the month applies only from that day: the row before covers the days up to it.
    const firstDay = `${lastDay.slice(0, 8)}01`;
    const earlier = <T>(key: string) => {
      const now = latest.get(key);
      if (!now || now.effectiveFrom <= firstDay) return undefined;
      const before = rows.find(
        (r) => r.key === key && r.effectiveFrom < now.effectiveFrom,
      );
      return before && { on: now.effectiveFrom, rule: before.value as T };
    };
    // A change in the law the tenant has not installed yet.
    const outdated = RULE_PRESETS.filter(
      (p) =>
        p.effectiveFrom &&
        p.effectiveFrom <= lastDay &&
        !rows.some(
          (r) => r.key === p.key && r.effectiveFrom >= p.effectiveFrom!,
        ),
    ).map((p) => p.key);
    const used = [...latest.values()].filter((r) =>
      [null, ptState.toUpperCase()].includes(stateOnly(r.key)),
    );
    return {
      outdated,
      rules: {
        pf: val('pf'),
        eps: val('eps'),
        pfEarlier: earlier('pf'),
        epsEarlier: earlier('eps'),
        esi: val('esi'),
        pt: ptRow?.value as Rules['pt'],
        lwf: val('lwf'),
        bonus: val('bonus'),
        gratuity: val('gratuity'),
        gratuityExit: val('gratuity_exit'),
        gratuityWaiver: val('gratuity_waiver'),
        bonusPayment: val('bonus_payment'),
        complianceDues: val('compliance_dues'),
        settlementDeadline: val('settlement_deadline'),
        esiPeriod: val('esi_period'),
        pfRounding: val('pf_rounding'),
        taxReliefs: val('tax_reliefs'),
        tdsReturn: val('tds_return'),
        tds: val('tds'),
        overtime: val('overtime'),
        encashment: val('leave_encashment'),
        shiftAllowance: val('shift_allowance'),
        commission: val('commission'),
        minimumWage: val(minWageKey(ptState)),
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
