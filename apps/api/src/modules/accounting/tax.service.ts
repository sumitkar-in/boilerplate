import { acVoucherType } from './entities/voucher-type';
import { inChunks } from '../../core/common/query/chunks';
import type { BranchScope } from '../../core/org';
import { scopeCondition } from './branch-scope';
import { isGstin } from '../../core/common/gstin';
import { acHsnCode } from './entities/tax-master';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { and, asc, desc, eq, lte, sql, inArray, gte } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { CURRENCY_EXPONENTS } from '@boilerplate/contracts';
import { AuditLogService } from '../../core/common/audit-log.service';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { CurrencyCode, RoundingMode } from '../../core/money';
import {
  calculateTax,
  TaxRuleError,
  type TaxComponentRate,
} from './domain/tax';
import type {
  CreateTaxRateDto,
  RetireTaxRateDto,
  PartyTaxProfileDto,
  TaxCreditRulesDto,
  TaxLedgerMapDto,
  TaxPreviewDto,
  TaxSettingsDto,
} from './dto/tax.dto';
import { acTaxCode } from './entities/tax-code';
import {
  BranchesService,
  type BranchRegistration,
  LegalEntitiesService,
} from '../../core/org';
import { regionProblem, taxIdProblem } from './domain/jurisdiction';
import { isUntaxed, supplyCategory, type SupplyType } from './domain/supply';
import {
  JURISDICTION_PACKS,
  jurisdictionPack,
} from './rules/presets/jurisdictions';
import {
  acPartyTaxProfile,
  acTaxCreditRule,
  acTaxLedgerMap,
  acTaxLine,
  acTaxRate,
  acTaxSettings,
} from './entities/tax';
import {
  assertDisjoint,
  creditFor,
  ledgerFor,
  ledgerMapKey,
  NATURE_FOR_TREATMENT,
  TaxPolicyError,
} from './domain/tax-policy';
import { acParty } from './entities/party';
import { acGroup } from './entities/group';
import { acLedger } from './entities/ledger';
import type { ItemInput } from './domain/invoice';
import type { TaxLineDraft } from './domain/voucher';
import {
  planDocumentTax,
  totalsByComponent,
  type CreditTreatment,
  type DocumentTaxPlan,
  type PlanItem,
  type TaxTreatment,
} from './domain/tax-plan';
import { claimDeadline } from './domain/itc';
import { itcRulesFor } from './rules/presets/itc-in';
import { acSettings, acVoucher } from './entities/voucher';
import {
  currentTaxPreset,
  TAX_BEGAN,
  TAX_PRESET_KEY,
} from './rules/presets/gst-sample';

/** The scheme under which a small business pays tax on its turnover and charges none. */
const COMPOSITION = 'simplified';

type Scope = 'always' | 'within' | 'between';

/** The tenant's rounding mode, or the preset's when the tenant has not chosen one: the default lives there. */
function roundingModeOf(tenantMode?: string | null): RoundingMode {
  const preset = currentTaxPreset();
  return (
    (tenantMode as RoundingMode | null | undefined) ?? preset.data.rounding.mode
  );
}

/** Tax rates in force on a date: for each component of a code, the latest row that started on or before it. */
export async function ratesInForce(
  db: NodePgDatabase,
  taxCodeId: string,
  asOf: string,
) {
  return db
    .selectDistinctOn([acTaxRate.component], {
      id: acTaxRate.id,
      component: acTaxRate.component,
      label: acTaxRate.label,
      scope: acTaxRate.scope,
      rateBp: acTaxRate.rateBp,
      effectiveFrom: acTaxRate.effectiveFrom,
      verified: acTaxRate.verified,
      retired: acTaxRate.retired,
    })
    .from(acTaxRate)
    .where(
      and(
        eq(acTaxRate.taxCodeId, taxCodeId),
        lte(acTaxRate.effectiveFrom, asOf),
      ),
    )
    .orderBy(acTaxRate.component, desc(acTaxRate.effectiveFrom))
    .then((rows) => rows.filter((r) => !r.retired));
}

const sameJurisdiction = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

@Injectable()
export class TaxService implements OnModuleInit {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly audit: AuditLogService,
    private readonly branches: BranchesService,
    private readonly companies: LegalEntitiesService,
  ) {}

  /** HSN or SAC codes by their id, for printed documents. */
  async hsnCodes(db: NodePgDatabase, ids: readonly string[]) {
    const rows = ids.length
      ? await db
          .select({ id: acHsnCode.id, code: acHsnCode.code })
          .from(acHsnCode)
          .where(inArray(acHsnCode.id, [...ids]))
      : [];
    return new Map(rows.map((r) => [r.id, r.code]));
  }

  onModuleInit() {
    this.companies.addRegistrationCheck((db, r) =>
      this.assertRegistration(db, r),
    );
    this.branches.addRegistrationCheck((db, r) =>
      this.assertRegistration(db, r),
    );
    this.branches.addCompanyCheck(async (db, branchId) => {
      const found = await db.execute(
        sql`SELECT to_regclass('ac_vouchers') IS NOT NULL AS found`,
      );
      if (!found.rows[0]?.found) return;
      const [posted] = await db
        .select({ id: acVoucher.id })
        .from(acVoucher)
        .where(eq(acVoucher.branchId, branchId))
        .limit(1);
      if (posted)
        throw new ConflictException(
          'This branch has posted vouchers: it stays in its company. Open a new branch for the other one',
        );
    });
  }

  /** A branch's registration must fit the country in the tax settings. No accounting tables or country = no check. */
  private async assertRegistration(db: NodePgDatabase, r: BranchRegistration) {
    const found = await db.execute(
      sql`SELECT to_regclass('ac_tax_settings') IS NOT NULL AS found`,
    );
    if (!found.rows[0]?.found) return;
    const [s] = await db.select().from(acTaxSettings);
    const pack = s?.country ? jurisdictionPack(s.country)?.data : undefined;
    const problem =
      (r.jurisdictionCode && regionProblem(pack, r.jurisdictionCode)) ||
      (r.taxRegistrationRef &&
        taxIdProblem(pack, r.jurisdictionCode, r.taxRegistrationRef));
    if (problem) throw new BadRequestException(problem);
  }

  // ---- rates (insert-only) ----------------------------------------------------------------------------

  async listRates(tenant: TenantContext, taxCodeId?: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(acTaxRate)
        .where(taxCodeId ? eq(acTaxRate.taxCodeId, taxCodeId) : undefined)
        .orderBy(asc(acTaxRate.component), desc(acTaxRate.effectiveFrom))
        .limit(500),
    );
  }

  async createRate(tenant: TenantContext, dto: CreateTaxRateDto) {
    const [row] = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [code] = await db
        .select()
        .from(acTaxCode)
        .where(eq(acTaxCode.id, dto.taxCodeId));
      assertFound(code, 'Tax code');
      // A duplicate (code, component, date) is the unique constraint's 409.
      return db
        .insert(acTaxRate)
        .values({
          taxCodeId: dto.taxCodeId,
          component: dto.component,
          label: dto.label,
          scope: dto.scope,
          rateBp: dto.rateBp,
          effectiveFrom: dto.effectiveFrom,
          verified: dto.verified ?? false,
          source: dto.source ?? null,
          createdBy: tenant.userId ?? null,
        })
        .returning();
    });
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.tax-rate.create',
      metadata: {
        taxCodeId: dto.taxCodeId,
        component: dto.component,
        rateBp: dto.rateBp,
        effectiveFrom: dto.effectiveFrom,
      },
    });
    return row;
  }

  /** Ends a component's rate from a date: a retired row, so history stays and older documents keep their rate. */
  async retireRate(tenant: TenantContext, dto: RetireTaxRateDto) {
    const row = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [code] = await db
        .select()
        .from(acTaxCode)
        .where(eq(acTaxCode.id, dto.taxCodeId));
      assertFound(code, 'Tax code');
      const current = (
        await ratesInForce(db, dto.taxCodeId, dto.effectiveFrom)
      ).find((r) => r.component === dto.component);
      if (!current)
        throw new ConflictException(
          `${dto.component} has no rate in force on ${dto.effectiveFrom}, so there is nothing to retire`,
        );
      const [created] = await db
        .insert(acTaxRate)
        .values({
          taxCodeId: dto.taxCodeId,
          component: dto.component,
          label: current.label,
          scope: current.scope,
          rateBp: 0,
          retired: true,
          effectiveFrom: dto.effectiveFrom,
          verified: false,
          source: dto.source ?? null,
          createdBy: tenant.userId ?? null,
        })
        .returning();
      return created;
    });
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.tax-rate.retire',
      metadata: {
        taxCodeId: dto.taxCodeId,
        component: dto.component,
        effectiveFrom: dto.effectiveFrom,
      },
    });
    return row;
  }

  // ---- settings and party profiles --------------------------------------------------------------------

  /** Refuses a jurisdiction code that is not on the list of the country chosen in the tax settings. No country = no check. */
  private async assertRegion(db: NodePgDatabase, code: string) {
    const [s] = await db.select().from(acTaxSettings);
    const problem = regionProblem(
      s?.country ? jurisdictionPack(s.country)?.data : undefined,
      code,
    );
    if (problem) throw new BadRequestException(problem);
  }

  /**
   * The sub-jurisdiction of a delivery address given as a country and a state code, for a sale with no party.
   * Nothing when the company has no tax set up; refused when it cannot be told, rather than guessed.
   */
  async regionOfAddress(
    tenant: TenantContext,
    country: string,
    state: string,
  ): Promise<string | undefined> {
    const [settings] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(acTaxSettings),
    );
    if (!settings?.jurisdictionCode) return undefined;
    const pack = settings.country
      ? jurisdictionPack(settings.country)?.data
      : undefined;
    if (!pack)
      throw new BadRequestException(
        'Set the country in the tax settings to tell where an order is taxed',
      );
    if (country.toUpperCase() !== pack.country)
      throw new BadRequestException(
        'The order is not delivered in this country: raise it by hand',
      );
    const wanted = state.toUpperCase();
    const region = pack.regions.find(
      (r) => r.abbreviation === wanted || r.aliases.includes(wanted),
    );
    if (!region)
      throw new BadRequestException(
        'The order has no state that can be matched: raise it by hand',
      );
    return region.code;
  }

  /** The countries that have a jurisdiction list. */
  countries() {
    return JURISDICTION_PACKS.map((p) => ({
      code: p.data.country,
      name: p.data.countryName,
      verified: p.verified,
    }));
  }

  /** The sub-jurisdictions of one country, for pickers. */
  jurisdictions(country: string) {
    const pack = jurisdictionPack(country);
    if (!pack)
      throw new NotFoundException(`No jurisdiction list for ${country}`);
    return { ...pack.data, verified: pack.verified, source: pack.source };
  }

  async getSettings(tenant: TenantContext) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(acTaxSettings),
    );
    // Nothing is defaulted here: a tenant that has not saved settings sees nulls, and the rounding mode
    // that will apply is reported from the preset, where the default is declared.
    return {
      country: row?.country ?? null,
      jurisdictionCode: row?.jurisdictionCode ?? null,
      scheme: row?.scheme ?? null,
      priceInclusiveDefault: row?.priceInclusiveDefault ?? null,
      roundingMode: row?.roundingMode ?? null,
      effectiveRoundingMode: roundingModeOf(row?.roundingMode),
    };
  }

  async putSettings(tenant: TenantContext, dto: TaxSettingsDto) {
    const [row] = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [current] = await db.select().from(acTaxSettings);
      const country = dto.country ?? current?.country ?? undefined;
      const code = dto.jurisdictionCode ?? current?.jurisdictionCode;
      if (dto.country && !jurisdictionPack(dto.country)) {
        throw new BadRequestException(
          `No jurisdiction list for country ${dto.country}`,
        );
      }
      if (country && code) {
        const problem = regionProblem(jurisdictionPack(country)?.data, code);
        if (problem) throw new BadRequestException(problem);
      }
      return db
        .insert(acTaxSettings)
        .values({
          id: true,
          country: dto.country ?? null,
          jurisdictionCode: dto.jurisdictionCode ?? null,
          // Left undefined when not given, so the column default applies (declared once, in the table).
          scheme: dto.scheme,
          priceInclusiveDefault: dto.priceInclusiveDefault,
          roundingMode: dto.roundingMode,
          lutNumber: dto.lutNumber,
          lutValidFrom: dto.lutValidFrom,
          lutValidTo: dto.lutValidTo,
        })
        .onConflictDoUpdate({
          target: acTaxSettings.id,
          set: {
            ...(dto.country !== undefined && { country: dto.country }),
            ...(dto.jurisdictionCode !== undefined && {
              jurisdictionCode: dto.jurisdictionCode,
            }),
            ...(dto.scheme !== undefined && { scheme: dto.scheme }),
            ...(dto.priceInclusiveDefault !== undefined && {
              priceInclusiveDefault: dto.priceInclusiveDefault,
            }),
            ...(dto.roundingMode !== undefined && {
              roundingMode: dto.roundingMode,
            }),
            ...(dto.lutNumber !== undefined && { lutNumber: dto.lutNumber }),
            ...(dto.lutValidFrom !== undefined && {
              lutValidFrom: dto.lutValidFrom,
            }),
            ...(dto.lutValidTo !== undefined && { lutValidTo: dto.lutValidTo }),
            updatedAt: new Date(),
          },
        })
        .returning();
    });
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.tax-settings.update',
      metadata: {
        country: row.country,
        scheme: row.scheme,
        jurisdictionCode: row.jurisdictionCode,
        roundingMode: row.roundingMode,
      },
    });
    return row;
  }

  async getProfile(tenant: TenantContext, partyId: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [p] = await db
        .select({ id: acParty.id })
        .from(acParty)
        .where(eq(acParty.id, partyId));
      assertFound(p, 'Party');
      return db
        .select()
        .from(acPartyTaxProfile)
        .where(eq(acPartyTaxProfile.partyId, partyId));
    });
    return (
      row ?? {
        partyId,
        jurisdictionCode: null,
        isConsumer: false,
        supplyType: 'regular',
      }
    );
  }

  async putProfile(
    tenant: TenantContext,
    partyId: string,
    dto: PartyTaxProfileDto,
  ) {
    const [row] = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [p] = await db
        .select({ id: acParty.id })
        .from(acParty)
        .where(eq(acParty.id, partyId));
      assertFound(p, 'Party');
      if (dto.jurisdictionCode)
        await this.assertRegion(db, dto.jurisdictionCode);
      return db
        .insert(acPartyTaxProfile)
        .values({
          partyId,
          jurisdictionCode: dto.jurisdictionCode ?? null,
          isConsumer: dto.isConsumer ?? false,
          supplyType: dto.supplyType,
        })
        .onConflictDoUpdate({
          target: acPartyTaxProfile.partyId,
          set: {
            jurisdictionCode: dto.jurisdictionCode ?? null,
            isConsumer: dto.isConsumer ?? false,
            ...(dto.supplyType && { supplyType: dto.supplyType }),
            updatedAt: new Date(),
          },
        })
        .returning();
    });
    return row;
  }

  // ---- preset -----------------------------------------------------------------------------------------

  /** Clones the immutable sample pack into this tenant's own rows. Safe to run again; never overwrites. */
  async installPreset(tenant: TenantContext) {
    const preset = currentTaxPreset();
    const counts = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        let codes = 0;
        let rates = 0;
        for (const c of preset.data.codes) {
          const inserted = await tx
            .insert(acTaxCode)
            .values({
              code: c.code,
              name: c.name,
              kind: c.kind,
              rateClass: c.rateClass,
            })
            .onConflictDoNothing()
            .returning({ id: acTaxCode.id });
          codes += inserted.length;
          const [row] = await tx
            .select({ id: acTaxCode.id })
            .from(acTaxCode)
            .where(sql`lower(${acTaxCode.code}) = lower(${c.code})`);
          // A rate that ended leaves a retired row on the day it did.
          const dated = c.rates.flatMap((r) => [
            { ...r, effectiveFrom: c.from ?? TAX_BEGAN, retired: false },
            ...(c.until
              ? [{ ...r, effectiveFrom: c.until, retired: true }]
              : []),
          ]);
          for (const r of dated) {
            const added = await tx
              .insert(acTaxRate)
              .values({
                taxCodeId: row.id,
                component: r.component,
                label: r.label,
                scope: r.scope,
                rateBp: r.rateBp,
                effectiveFrom: r.effectiveFrom,
                retired: r.retired,
                verified: preset.verified,
                source: preset.source ?? null,
                createdBy: tenant.userId ?? null,
              })
              .onConflictDoNothing()
              .returning({ id: acTaxRate.id });
            rates += added.length;
          }
        }
        for (const [rateClass, treatment] of Object.entries(
          preset.data.creditRules,
        )) {
          await tx
            .insert(acTaxCreditRule)
            .values({ rateClass, treatment })
            .onConflictDoNothing();
        }
        // The component ledgers and the map. Skipped (not failed) when the chart is not installed yet:
        // run the install again after installing the default chart.
        let ledgers = 0;
        let ledgersSkipped = 0;
        for (const l of preset.data.ledgers) {
          const [group] = await tx
            .select({ id: acGroup.id })
            .from(acGroup)
            .where(eq(acGroup.templateCode, l.groupTemplateCode));
          if (!group) {
            ledgersSkipped += 1;
            continue;
          }
          const find = () =>
            tx
              .select({ id: acLedger.id })
              .from(acLedger)
              .where(sql`lower(${acLedger.code}) = lower(${l.code})`);
          let [ledger] = await find();
          if (!ledger) {
            await tx
              .insert(acLedger)
              .values({
                name: l.name,
                code: l.code,
                nature: l.nature,
                groupId: group.id,
                isSystem: true,
              })
              .onConflictDoNothing();
            [ledger] = await find();
            ledgers += 1;
          }
          await tx
            .insert(acTaxLedgerMap)
            .values({
              direction: l.direction,
              component: l.component,
              treatment: l.treatment,
              ledgerId: ledger.id,
            })
            .onConflictDoNothing();
        }
        return { codes, rates, ledgers, ledgersSkipped };
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.tax-preset.install',
      metadata: { preset: TAX_PRESET_KEY, version: preset.version, ...counts },
    });
    return {
      preset: TAX_PRESET_KEY,
      version: preset.version,
      verified: preset.verified,
      ...counts,
    };
  }

  // ---- tax on a document (used by invoices and expenses) ----------------------------------------------

  /**
   * The tax for a document's items, ready to post: the amount to post to each item's own ledger, one voucher
   * line per tax component and treatment, and the tax lines to store. Null when no item carries a tax code.
   * Rounding, credit treatment and ledgers come from the tenant's tax policy; nothing is created on the fly.
   */
  async planDocument(
    tenant: TenantContext,
    a: {
      docKind:
        'sales' | 'sales_return' | 'purchase' | 'purchase_return' | 'expense';
      date: string;
      currency: string;
      items: ReadonlyArray<{ amount: bigint; taxCodeId?: string }>;
      partyId?: string;
      counterpartyJurisdiction?: string;
      /** A walk-in sale at the counter: with no party, the buyer is taken to be in the seller's own jurisdiction. */
      counterpartyIsLocal?: boolean;
      priceInclusive?: boolean;
      /** The buyer pays the tax itself: the liability lines come back in `selfAssessed`. */
      reverseCharge?: boolean;
      /** The branch the document is booked on: its jurisdiction is the company's side of the supply. */
      branchId?: string;
      /** The day a purchase is booked, when later than its `date`: credit cannot be taken after its last day. */
      bookedOn?: string;
      /** The item ledgers of the document, so a tax ledger that is also an item ledger is refused. */
      itemLedgerIds?: readonly string[];
    },
  ): Promise<null | {
    itemAmounts: bigint[];
    taxLines: TaxLineDraft[];
    ledgerLines: ItemInput[];
    selfAssessed?: ItemInput[];
  }> {
    if (!a.items.some((i) => i.taxCodeId)) return null;
    const isSales = a.docKind === 'sales' || a.docKind === 'sales_return';
    const direction = isSales ? 'output' : 'input';
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [settings] = await db.select().from(acTaxSettings);
      const home = await this.branches.homeOf(
        db,
        a.branchId,
        settings?.jurisdictionCode,
      );
      const own = home.state;
      if (!settings || !own) {
        throw new BadRequestException(
          'Set the company jurisdiction in the tax settings first',
        );
      }
      // Place of supply: an explicit jurisdiction on the document wins, then the party's tax profile. A sale to a
      // party with no profile is an unregistered (B2C) sale taken to be local, like a walk-in at the counter.
      let counterparty = a.counterpartyJurisdiction;
      const [profile] = a.partyId
        ? await db
            .select()
            .from(acPartyTaxProfile)
            .where(eq(acPartyTaxProfile.partyId, a.partyId))
        : [];
      const category = supplyCategory(
        (profile?.supplyType as SupplyType | undefined) ?? 'regular',
        isSales,
        a.date,
        {
          number: home.further ? null : settings.lutNumber,
          validFrom: settings.lutValidFrom,
          validTo: settings.lutValidTo,
        },
      );
      // Zero-rated under a letter of undertaking: nothing is charged.
      if (isUntaxed(category)) return null;
      // Under the composition scheme no tax is charged to a buyer, and none paid can be claimed.
      const composition = settings.scheme === COMPOSITION;
      if (composition && isSales) return null;
      const rule = itcRulesFor(settings.country, a.date);
      const tooLate =
        !a.reverseCharge &&
        !!rule &&
        !!a.bookedOn &&
        a.bookedOn > claimDeadline(a.date, rule);
      if (a.partyId && !counterparty) {
        if (profile)
          counterparty =
            profile.jurisdictionCode ??
            (profile.supplyType === 'overseas' ? own : undefined);
        else if (isSales) {
          // A registered buyer's state is the start of its GSTIN; without one it is taken to be local.
          const [party] = await db
            .select({ taxId: acParty.taxId })
            .from(acParty)
            .where(eq(acParty.id, a.partyId));
          counterparty = isGstin(party?.taxId)
            ? party.taxId!.trim().slice(0, 2)
            : own;
        } else {
          throw new BadRequestException(
            'The party has no tax profile: set its jurisdiction first',
          );
        }
      }
      if (!counterparty && a.counterpartyIsLocal) counterparty = own;
      if (!counterparty) {
        throw new BadRequestException(
          'Give a party with a tax profile or a counterpartyJurisdiction',
        );
      }
      if (a.counterpartyJurisdiction || (!a.partyId && !a.counterpartyIsLocal))
        await this.assertRegion(db, counterparty);
      // A supply to a SEZ or abroad is an inter-state one, whatever the states say.
      const supply =
        category === 'domestic' && sameJurisdiction(own, counterparty)
          ? 'within'
          : 'between';

      const ids = [
        ...new Set(a.items.flatMap((i) => (i.taxCodeId ? [i.taxCodeId] : []))),
      ];
      const codes = new Map<string, typeof acTaxCode.$inferSelect>();
      const rates = new Map<string, Awaited<ReturnType<typeof ratesInForce>>>();
      for (const id of ids) {
        const [code] = await db
          .select()
          .from(acTaxCode)
          .where(eq(acTaxCode.id, id));
        if (!code)
          throw new BadRequestException(
            'A tax code on the document was not found',
          );
        if (!code.isActive)
          throw new BadRequestException(`Tax code ${code.code} is inactive`);
        const inForce = await ratesInForce(db, id, a.date);
        if (
          inForce.length === 0 &&
          code.rateClass !== 'exempt' &&
          code.rateClass !== 'out-of-scope'
        ) {
          throw new ConflictException(
            `No rate is in force for ${code.code} on ${a.date}`,
          );
        }
        codes.set(id, code);
        rates.set(id, inForce);
      }

      const creditRules = new Map(
        (await db.select().from(acTaxCreditRule)).map((r) => [
          r.rateClass,
          r.treatment as CreditTreatment,
        ]),
      );
      const ledgerMap = new Map(
        (await db.select().from(acTaxLedgerMap)).map((r) => [
          `${r.direction}\u0000${r.component}\u0000${r.treatment}`,
          r.ledgerId,
        ]),
      );
      const items: PlanItem[] = a.items.map((i) => ({
        amount: i.amount,
        tax: i.taxCodeId
          ? {
              taxCodeId: i.taxCodeId,
              credit:
                direction === 'input' && (composition || tooLate)
                  ? 'blocked'
                  : direction === 'input'
                    ? this.credit(
                        creditRules,
                        codes.get(i.taxCodeId)!.rateClass,
                      )
                    : 'recoverable',
              components: rates.get(i.taxCodeId)!.map((r) => ({
                component: r.component,
                scope: r.scope as Scope,
                rateBp: r.rateBp,
                rateId: r.id,
                label: r.label,
              })),
            }
          : undefined,
      }));
      let plan: DocumentTaxPlan;
      try {
        plan = planDocumentTax({
          currency: a.currency as CurrencyCode,
          items,
          supply,
          direction,
          // A supplier under reverse charge bills no tax, so there is none inside its prices.
          priceInclusive:
            !a.reverseCharge &&
            (a.priceInclusive ?? settings.priceInclusiveDefault),
          mode: roundingModeOf(settings.roundingMode),
        });
      } catch (e) {
        if (e instanceof TaxRuleError) throw new BadRequestException(e.message);
        throw e;
      }

      const ledgerId = (component: string, treatment: TaxTreatment): string => {
        try {
          return ledgerFor(ledgerMap, direction, component, treatment);
        } catch (e) {
          if (e instanceof TaxPolicyError)
            throw new ConflictException(e.message);
          throw e;
        }
      };
      const totals = totalsByComponent(plan.taxLines);
      // Its own ledger when one is mapped for reverse charge, else where output tax is owed.
      const owed = (component: string): string =>
        ledgerMap.get(ledgerMapKey('reverse', component, 'payable')) ??
        this.mapped(ledgerMap, 'output', component, 'payable');
      const used = totals.map((t) => ledgerId(t.component, t.treatment));
      if (a.reverseCharge) used.push(...totals.map((t) => owed(t.component)));
      try {
        assertDisjoint(used, a.itemLedgerIds ?? []);
      } catch (e) {
        if (e instanceof TaxPolicyError)
          throw new BadRequestException(e.message);
        throw e;
      }
      return {
        ...(a.reverseCharge && {
          selfAssessed: totals
            .filter((t) => t.amountMinor > 0n)
            .map((t) => ({
              ledgerId: owed(t.component),
              minor: t.amountMinor,
              narration: `${t.label} tax (reverse charge)`,
            })),
        }),
        itemAmounts: plan.itemAmounts,
        taxLines: plan.taxLines.map((l) => ({
          ...l,
          ledgerId: ledgerId(l.component, l.treatment),
        })),
        ledgerLines: totals
          .filter((t) => t.amountMinor > 0n)
          .map((t) => ({
            ledgerId: ledgerId(t.component, t.treatment),
            minor: t.amountMinor,
            narration: `${t.label} tax`,
          })),
      };
    });
  }

  /** The credit treatment for a rate class; a missing rule is a conflict, never a silent "claimable". */
  private credit(
    rules: ReadonlyMap<string, CreditTreatment>,
    rateClass: string,
  ): CreditTreatment {
    try {
      return creditFor(rules, rateClass);
    } catch (e) {
      if (e instanceof TaxPolicyError) throw new ConflictException(e.message);
      throw e;
    }
  }

  // ---- tax policy: credit rules and the component to ledger map ---------------------------------------

  private mapped(
    map: Map<string, string>,
    direction: 'output' | 'input',
    component: string,
    treatment: TaxTreatment,
  ): string {
    try {
      return ledgerFor(map, direction, component, treatment);
    } catch (e) {
      if (e instanceof TaxPolicyError) throw new ConflictException(e.message);
      throw e;
    }
  }

  async getCreditRules(tenant: TenantContext) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(acTaxCreditRule).orderBy(asc(acTaxCreditRule.rateClass)),
    );
    return {
      rules: rows.map((r) => ({
        rateClass: r.rateClass,
        treatment: r.treatment,
      })),
    };
  }

  async putCreditRules(tenant: TenantContext, dto: TaxCreditRulesDto) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        for (const r of dto.rules) {
          await tx
            .insert(acTaxCreditRule)
            .values({ rateClass: r.rateClass, treatment: r.treatment })
            .onConflictDoUpdate({
              target: acTaxCreditRule.rateClass,
              set: { treatment: r.treatment, updatedAt: new Date() },
            });
        }
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.tax-credit-rules.update',
      metadata: { rules: dto.rules.length },
    });
    return this.getCreditRules(tenant);
  }

  async getLedgerMap(tenant: TenantContext) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(acTaxLedgerMap)
        .orderBy(
          asc(acTaxLedgerMap.direction),
          asc(acTaxLedgerMap.component),
          asc(acTaxLedgerMap.treatment),
        ),
    );
    return {
      entries: rows.map((r) => ({
        direction: r.direction,
        component: r.component,
        treatment: r.treatment,
        ledgerId: r.ledgerId,
      })),
    };
  }

  /** Maps components to ledgers. The ledger's nature must suit the treatment, and a party ledger never will. */
  async putLedgerMap(tenant: TenantContext, dto: TaxLedgerMapDto) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        for (const e of dto.entries) {
          const [ledger] = await tx
            .select({ nature: acLedger.nature })
            .from(acLedger)
            .where(eq(acLedger.id, e.ledgerId));
          if (!ledger)
            throw new BadRequestException('A mapped ledger was not found');
          const need = NATURE_FOR_TREATMENT[e.treatment];
          if (ledger.nature !== need) {
            throw new BadRequestException(
              `A ${e.treatment} tax ledger must be a ${need} ledger`,
            );
          }
          await tx
            .insert(acTaxLedgerMap)
            .values(e)
            .onConflictDoUpdate({
              target: [
                acTaxLedgerMap.direction,
                acTaxLedgerMap.component,
                acTaxLedgerMap.treatment,
              ],
              set: { ledgerId: e.ledgerId, updatedAt: new Date() },
            });
        }
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.tax-ledger-map.update',
      metadata: { entries: dto.entries.length },
    });
    return this.getLedgerMap(tenant);
  }

  /** Tax lines of one voucher. */
  /** Taxable value and tax of every line of the given vouchers, keyed `voucher:line`. */
  async amountsByLine(db: NodePgDatabase, voucherIds: readonly string[]) {
    const out = new Map<string, { net: bigint; tax: bigint }>();
    for (const ids of inChunks(voucherIds)) {
      const rows = await db
        .select({
          voucherId: acTaxLine.voucherId,
          itemNo: acTaxLine.itemNo,
          baseMinor: acTaxLine.baseMinor,
          amountMinor: acTaxLine.amountMinor,
        })
        .from(acTaxLine)
        .where(inArray(acTaxLine.voucherId, ids));
      for (const r of rows) {
        const key = `${r.voucherId}:${r.itemNo}`;
        const tax = (out.get(key)?.tax ?? 0n) + r.amountMinor;
        out.set(key, { net: r.baseMinor, tax });
      }
    }
    return out;
  }

  /**
   * Tax by component and rate over posted vouchers. Credit and debit notes take tax back, and so does a
   * reversal, which carries the tax lines of the voucher it reverses. Zero-rated lines follow the same sign.
   */
  async collected(
    db: NodePgDatabase,
    from: string,
    to: string,
    scope: BranchScope,
  ) {
    const takesBack = sql`(${acVoucherType.kind} IN ('credit_note', 'debit_note')) <> (${acVoucher.reversalOfId} IS NOT NULL)`;
    const signed = (
      column: typeof acTaxLine.baseMinor | typeof acTaxLine.amountMinor,
    ) =>
      sql<string>`coalesce(sum(CASE WHEN ${takesBack} THEN -${column} ELSE ${column} END), 0)::text`;
    return db
      .select({
        direction: acTaxLine.direction,
        component: acTaxLine.component,
        rateBp: acTaxLine.rateBp,
        base: signed(acTaxLine.baseMinor),
        amount: signed(acTaxLine.amountMinor),
      })
      .from(acVoucher)
      .innerJoin(acVoucherType, eq(acVoucherType.id, acVoucher.voucherTypeId))
      .innerJoin(
        acTaxLine,
        sql`${acTaxLine.voucherId} = coalesce(${acVoucher.reversalOfId}, ${acVoucher.id})`,
      )
      .where(
        and(
          gte(acVoucher.voucherDate, from),
          lte(acVoucher.voucherDate, to),
          scopeCondition(acVoucher.branchId, scope),
        ),
      )
      .groupBy(acTaxLine.direction, acTaxLine.component, acTaxLine.rateBp)
      .orderBy(acTaxLine.direction, acTaxLine.component, acTaxLine.rateBp);
  }

  async linesOf(tenant: TenantContext, voucherId: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(acTaxLine)
        .where(eq(acTaxLine.voucherId, voucherId))
        .orderBy(asc(acTaxLine.itemNo), asc(acTaxLine.component)),
    );
    return rows.map((r) => ({
      ...r,
      baseMinor: r.baseMinor.toString(),
      amountMinor: r.amountMinor.toString(),
    }));
  }

  // ---- preview (no posting) ---------------------------------------------------------------------------

  async preview(tenant: TenantContext, dto: TaxPreviewDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [code] = await db
        .select()
        .from(acTaxCode)
        .where(eq(acTaxCode.id, dto.taxCodeId));
      assertFound(code, 'Tax code');
      if (!code.isActive) throw new BadRequestException('Tax code is inactive');
      const [settings] = await db.select().from(acTaxSettings);
      const [books] = await db.select().from(acSettings);
      const home = await this.branches.homeOf(
        db,
        dto.branchId,
        settings?.jurisdictionCode,
      );
      const supplier = home.state;
      if (!settings || !supplier) {
        throw new BadRequestException(
          'Set the company jurisdiction in the tax settings first',
        );
      }
      let customer = dto.customerJurisdiction;
      if (dto.partyId && !customer) {
        const [profile] = await db
          .select()
          .from(acPartyTaxProfile)
          .where(eq(acPartyTaxProfile.partyId, dto.partyId));
        // No profile: an unregistered (B2C) customer, taken to be local.
        customer = profile?.jurisdictionCode ?? supplier;
      }
      if (!customer) {
        throw new BadRequestException(
          'Give a partyId or a customerJurisdiction',
        );
      }
      const currency = dto.currency ?? books?.baseCurrency;
      if (!currency || !(currency in CURRENCY_EXPONENTS)) {
        throw new BadRequestException(
          'Give a currency or set the base currency',
        );
      }
      const rates = await ratesInForce(db, code.id, dto.date);
      if (
        rates.length === 0 &&
        code.rateClass !== 'exempt' &&
        code.rateClass !== 'out-of-scope'
      ) {
        throw new ConflictException(
          `No rate is in force for ${code.code} on ${dto.date}`,
        );
      }
      const components: TaxComponentRate[] = rates.map((r) => ({
        component: r.component,
        scope: r.scope as Scope,
        rateBp: r.rateBp,
      }));
      const supply = sameJurisdiction(supplier, customer)
        ? 'within'
        : 'between';
      try {
        const result = calculateTax({
          currency: currency as CurrencyCode,
          lines: dto.lines.map((l) => BigInt(l.amountMinor)),
          components,
          supply,
          priceInclusive: dto.priceInclusive ?? settings.priceInclusiveDefault,
          mode: roundingModeOf(settings.roundingMode),
        });
        return {
          currency,
          supply,
          taxCode: { id: code.id, code: code.code, rateClass: code.rateClass },
          // Planning defaults until an adviser signs them off: surface it so no one treats a preview as advice.
          verified: rates.length > 0 && rates.every((r) => r.verified),
          rates: rates.map((r) => ({
            id: r.id,
            component: r.component,
            label: r.label,
            scope: r.scope,
            rateBp: r.rateBp,
            effectiveFrom: r.effectiveFrom,
          })),
          baseMinor: result.baseMinor.toString(),
          taxMinor: result.taxMinor.toString(),
          grossMinor: result.grossMinor.toString(),
          lines: result.lines.map((l) => ({
            baseMinor: l.baseMinor.toString(),
            taxMinor: l.taxMinor.toString(),
            components: l.components.map((c) => ({
              component: c.component,
              rateBp: c.rateBp,
              amountMinor: c.amountMinor.toString(),
            })),
          })),
        };
      } catch (e) {
        if (e instanceof TaxRuleError) throw new BadRequestException(e.message);
        throw e;
      }
    });
  }
}
