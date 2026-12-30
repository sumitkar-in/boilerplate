import { assertNotBackdated } from './backdating-check';
import { acBankSettings } from './entities/bank-account';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  PARTY_CONTROL_KINDS,
  type PartyControlKind,
  type SystemLedgerRole,
} from '@boilerplate/contracts';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { AuditLogService } from '../../core/common/audit-log.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AgeingError, DEFAULT_EDGES, validateEdges } from './domain/ageing';
import { PartyRuleError, assertCodeTemplate } from './domain/party';
import { acGroup } from './entities/group';
import { acLedger } from './entities/ledger';
import { acParty } from './entities/party';
import { acPartySettings, acSystemLedger } from './entities/settings-maps';
import { acSettings, acVoucherLine } from './entities/voucher';
import { acVoucherType } from './entities/voucher-type';
import { CALENDAR_YEAR_START } from './domain/year-end';
import { FISCAL_YEAR_START_BY_CURRENCY } from './rules/presets/fiscal-year';
import { CHART_PRESET } from './rules/presets/chart-default';

type Db = NodePgDatabase;

/**
 * Books-level settings: the base currency (set before the first posting, locked after it by the database), where
 * each party's own ledger goes, and which ledger plays each system role. The last two are filled when the default
 * chart is installed and can be changed by an admin; nothing looks a ledger up by its code string.
 */
@Injectable()
export class AccountingSettingsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly audit: AuditLogService,
  ) {}

  /** The month the books' financial year starts in. */
  async fiscalYearStartMonth(db: Pick<Db, 'select'>): Promise<number> {
    const [row] = await db
      .select({ month: acSettings.fiscalYearStartMonth })
      .from(acSettings);
    return row?.month ?? CALENDAR_YEAR_START;
  }

  async get(tenant: TenantContext) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(acSettings),
    );
    return {
      baseCurrency: row?.baseCurrency ?? null,
      ageingEdges: row?.ageingEdges ?? null,
      defaultAgeingEdges: [...DEFAULT_EDGES],
      backdateDays: row?.backdateDays ?? null,
    };
  }

  async setBaseCurrency(tenant: TenantContext, currency: string) {
    // A change after vouchers exist is rejected by the ac_settings_lock trigger (400 via the Postgres filter).
    const yearStart = FISCAL_YEAR_START_BY_CURRENCY[currency];
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(acSettings)
        .set({
          baseCurrency: currency,
          // Only the first choice of currency brings its usual year, and never over one already chosen.
          ...(yearStart && {
            fiscalYearStartMonth: sql`CASE WHEN ${acSettings.baseCurrency} IS NULL
              AND ${acSettings.fiscalYearStartMonth} = ${CALENDAR_YEAR_START}
              THEN ${yearStart} ELSE ${acSettings.fiscalYearStartMonth} END`,
          }),
        })
        .where(eq(acSettings.id, true))
        .returning(),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.settings.base-currency',
      metadata: { currency },
    });
    return { baseCurrency: row.baseCurrency };
  }

  /** The tenant's own ageing edges, or null to use the default. */
  async ageingEdges(db: Db): Promise<number[] | null> {
    const [row] = await db
      .select({ edges: acSettings.ageingEdges })
      .from(acSettings);
    return row?.edges ?? null;
  }

  /** Sets the tenant's ageing edges; null or none goes back to the default. */
  async putAgeingEdges(tenant: TenantContext, edges: number[] | null) {
    let valid: number[] | null = null;
    try {
      valid = edges ? validateEdges(edges) : null;
    } catch (e) {
      if (e instanceof AgeingError) throw new BadRequestException(e.message);
      throw e;
    }
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(acSettings)
        .set({ ageingEdges: valid })
        .where(eq(acSettings.id, true)),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.settings.ageing-edges',
      metadata: { edges: valid },
    });
    return this.get(tenant);
  }

  async putBankMatching(tenant: TenantContext, days: number) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(acSettings)
        .set({ bankMatchDays: days })
        .where(eq(acSettings.id, true)),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.settings.bank_matching',
      metadata: { days },
    });
    return { days };
  }

  async putBackdating(tenant: TenantContext, days: number | null) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(acSettings)
        .set({ backdateDays: days })
        .where(eq(acSettings.id, true)),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.settings.backdating',
      metadata: { days },
    });
    return this.get(tenant);
  }

  assertEntryDate(tenant: TenantContext, voucherDate: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      assertNotBackdated(db, voucherDate),
    );
  }

  /** The ledger that plays `role`, or 409 when the books have not mapped it (install the default chart). */
  async systemLedgerId(db: Db, role: SystemLedgerRole): Promise<string> {
    const [row] = await db
      .select({ id: acSystemLedger.ledgerId })
      .from(acSystemLedger)
      .where(eq(acSystemLedger.role, role));
    if (row) return row.id;
    const healed = await this.defaultLedgerFor(db, role);
    if (healed) return healed;
    throw new ConflictException(
      `No ledger is set for the ${role.replace('_', ' ')} role: install the default chart or set it in the accounting settings`,
    );
  }

  /**
   * A role the default chart defines but this tenant lacks (its chart was installed before the role existed):
   * the default ledger is created under the default group, when the tenant has that group, and mapped to the
   * role. A tenant that has no such group gets the plain "not set" refusal instead.
   */
  private async defaultLedgerFor(
    db: Db,
    role: SystemLedgerRole,
  ): Promise<string | null> {
    const preset = CHART_PRESET.data.ledgers.find((l) => l.role === role);
    if (!preset) return null;
    const ledgerId = await this.ensureLedger(db, {
      group: preset.group,
      code: preset.code,
      name: preset.name,
      nature: preset.nature,
    });
    if (ledgerId)
      await db
        .insert(acSystemLedger)
        .values({ role, ledgerId })
        .onConflictDoNothing();
    return ledgerId;
  }

  /**
   * The ledger with this code, made under the tenant's group of that template code when it is missing; null when
   * the tenant has no such group (no default chart). Other modules use it to give themselves default ledgers.
   */
  async ensureLedger(
    db: Db,
    spec: { group: string; code: string; name: string; nature: string },
  ): Promise<string | null> {
    const [group] = await db
      .select({ id: acGroup.id })
      .from(acGroup)
      .where(eq(acGroup.templateCode, spec.group));
    if (!group) return null;
    const [existing] = await db
      .select({ id: acLedger.id })
      .from(acLedger)
      .where(sql`lower(${acLedger.code}) = lower(${spec.code})`);
    if (existing) return existing.id;
    const [created] = await db
      .insert(acLedger)
      .values({
        name: spec.name,
        code: spec.code,
        nature: spec.nature as never,
        groupId: group.id,
        isSystem: true,
      })
      .returning({ id: acLedger.id });
    return created.id;
  }

  /** Returns the customer's receivable sub-ledger id, or throws if missing/inactive. */
  async receivableLedgerId(db: Db, partyId: string): Promise<string> {
    const [party] = await db
      .select({
        kind: acParty.kind,
        isActive: acParty.isActive,
        receivableLedgerId: acParty.receivableLedgerId,
      })
      .from(acParty)
      .where(eq(acParty.id, partyId));
    if (!party) throw new BadRequestException('Customer not found');
    if (!party.isActive) throw new BadRequestException('Customer is inactive');
    if (party.kind === 'vendor')
      throw new BadRequestException('Choose a customer, not a vendor');
    if (!party.receivableLedgerId)
      throw new ConflictException('Customer has no receivable ledger');
    return party.receivableLedgerId;
  }

  /** The first active journal voucher type, for postings other modules make; 409 when none is installed. */
  journalVoucherTypeId(db: Db): Promise<string> {
    return this.voucherTypeIdOfKind(db, 'journal');
  }

  /** The first active voucher type of a kind (sales, purchase, journal ...); 409 when none is installed. */
  async voucherTypeIdOfKind(db: Db, kind: string): Promise<string> {
    const [type] = await db
      .select({ id: acVoucherType.id })
      .from(acVoucherType)
      .where(
        and(eq(acVoucherType.kind, kind), eq(acVoucherType.isActive, true)),
      )
      .orderBy(asc(acVoucherType.code))
      .limit(1);
    if (!type) {
      throw new ConflictException(
        `No active ${kind} voucher type. Install the default voucher types first`,
      );
    }
    return type.id;
  }

  /** Debit minus credit on the ledger that plays `role`, or null when no ledger is mapped. */
  async systemLedgerBalance(
    db: Db,
    role: SystemLedgerRole,
  ): Promise<bigint | null> {
    const [map] = await db
      .select({ id: acSystemLedger.ledgerId })
      .from(acSystemLedger)
      .where(eq(acSystemLedger.role, role));
    if (!map) return null;
    const [row] = await db
      .select({
        net: sql<string>`coalesce(sum(${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor}), 0)::text`,
      })
      .from(acVoucherLine)
      .where(eq(acVoucherLine.ledgerId, map.id));
    return BigInt(row.net);
  }

  /** The control group and ledger code template for a party's own ledger, or 409 when not set up. */
  async partyControl(db: Db, kind: PartyControlKind) {
    const [row] = await db
      .select({
        groupId: acPartySettings.controlGroupId,
        codeTemplate: acPartySettings.codeTemplate,
        nature: acGroup.nature,
      })
      .from(acPartySettings)
      .innerJoin(acGroup, eq(acGroup.id, acPartySettings.controlGroupId))
      .where(eq(acPartySettings.kind, kind));
    if (!row) {
      throw new ConflictException(
        'Install the default chart of accounts first: the control groups for party ledgers are not set',
      );
    }
    return row;
  }

  /**
   * Every role the default chart defines but this tenant has not mapped gets its default ledger, made under the
   * default group, the first time the settings are read; a tenant without the default chart is left as it is.
   */
  private async fillDefaultRoles(db: Db) {
    const mapped = new Set(
      (await db.select({ role: acSystemLedger.role }).from(acSystemLedger)).map(
        (r) => r.role,
      ),
    );
    for (const l of CHART_PRESET.data.ledgers)
      if (l.role && !mapped.has(l.role))
        await this.defaultLedgerFor(db, l.role);
  }

  async getMaps(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.fillDefaultRoles(db);
      return this.mapsOf(db);
    });
  }

  private async mapsOf(db: Db) {
    return {
      partyControl: await db
        .select({
          kind: acPartySettings.kind,
          controlGroupId: acPartySettings.controlGroupId,
          codeTemplate: acPartySettings.codeTemplate,
        })
        .from(acPartySettings),
      systemLedgers: await db
        .select({
          role: acSystemLedger.role,
          ledgerId: acSystemLedger.ledgerId,
        })
        .from(acSystemLedger),
      roleNatures: CHART_PRESET.data.roleNatures,
      partyNatures: Object.fromEntries(
        PARTY_CONTROL_KINDS.map((k) => [
          k,
          CHART_PRESET.data.partyControl[k].nature,
        ]),
      ),
    };
  }

  async putSystemLedgers(
    tenant: TenantContext,
    entries: Array<{ role: SystemLedgerRole; ledgerId: string }>,
  ) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const ids = [...new Set(entries.map((e) => e.ledgerId))];
        const ledgers = ids.length
          ? await tx
              .select({ id: acLedger.id, nature: acLedger.nature })
              .from(acLedger)
              .where(inArray(acLedger.id, ids))
          : [];
        const natureOf = new Map(ledgers.map((l) => [l.id, l.nature]));
        for (const e of entries) {
          const nature = natureOf.get(e.ledgerId);
          if (!nature) throw new BadRequestException('Ledger not found');
          const want = CHART_PRESET.data.roleNatures[e.role];
          if (nature !== want) {
            throw new BadRequestException(
              `The ${e.role.replace('_', ' ')} role needs a ${want} ledger`,
            );
          }
          await tx
            .insert(acSystemLedger)
            .values({ role: e.role, ledgerId: e.ledgerId })
            .onConflictDoUpdate({
              target: acSystemLedger.role,
              set: { ledgerId: e.ledgerId, updatedAt: sql`now()` },
            });
        }
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.settings.system-ledgers',
      metadata: { roles: entries.map((e) => e.role) },
    });
    return this.getMaps(tenant);
  }

  async putPartyControl(
    tenant: TenantContext,
    entries: Array<{
      kind: PartyControlKind;
      controlGroupId: string;
      codeTemplate: string;
    }>,
  ) {
    for (const e of entries) {
      try {
        assertCodeTemplate(e.codeTemplate);
      } catch (err) {
        if (err instanceof PartyRuleError)
          throw new BadRequestException(err.message);
        throw err;
      }
    }
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        for (const e of entries) {
          const [group] = await tx
            .select({ nature: acGroup.nature })
            .from(acGroup)
            .where(eq(acGroup.id, e.controlGroupId));
          if (!group) throw new BadRequestException('Group not found');
          const want = CHART_PRESET.data.partyControl[e.kind].nature;
          if (group.nature !== want) {
            throw new BadRequestException(
              `The ${e.kind} control group must be a ${want} group`,
            );
          }
          await tx
            .insert(acPartySettings)
            .values(e)
            .onConflictDoUpdate({
              target: acPartySettings.kind,
              set: {
                controlGroupId: e.controlGroupId,
                codeTemplate: e.codeTemplate,
                updatedAt: sql`now()`,
              },
            });
        }
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.settings.party-control',
      metadata: { kinds: entries.map((e) => e.kind) },
    });
    return this.getMaps(tenant);
  }

  /**
   * Called by the chart install, in its transaction: fills the party control and system-ledger settings from the
   * preset. A tenant's own choice is never overwritten, so installing again is safe.
   */
  async seedFromPreset(
    tx: Db,
    groupIds: Map<string, string>,
    ledgerIds: Map<string, string>,
  ) {
    const preset = CHART_PRESET.data;
    for (const kind of PARTY_CONTROL_KINDS) {
      const c = preset.partyControl[kind];
      const groupId = groupIds.get(c.group);
      if (!groupId) continue;
      await tx
        .insert(acPartySettings)
        .values({ kind, controlGroupId: groupId, codeTemplate: c.codeTemplate })
        .onConflictDoNothing();
    }
    const bankGroup = groupIds.get(preset.bankAccount.group);
    if (bankGroup) {
      await tx
        .insert(acBankSettings)
        .values({
          groupId: bankGroup,
          codeTemplate: preset.bankAccount.codeTemplate,
        })
        .onConflictDoNothing();
    }
    for (const l of preset.ledgers) {
      const ledgerId = l.role ? ledgerIds.get(l.code) : undefined;
      if (!l.role || !ledgerId) continue;
      await tx
        .insert(acSystemLedger)
        .values({ role: l.role, ledgerId })
        .onConflictDoNothing();
    }
  }
}
