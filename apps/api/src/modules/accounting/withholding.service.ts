import { BadRequestException, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  sql,
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import { listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { isGstin } from '../../core/common/gstin';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { acVoucher } from './entities/voucher';
import { liableBase, rateFor, withheld, yearStart } from './domain/withholding';
import type { InstallWithholdingDto } from './dto/withholding.dto';
import { acLedger } from './entities/ledger';
import { acParty } from './entities/party';
import {
  acWithholdingEntry,
  acWithholdingSection,
} from './entities/withholding';
import {
  acPartyPan,
  acWithholdingCertificate,
} from './entities/withholding-returns';
import {
  WITHHOLDING_PRESETS,
  WITHHOLDING_ROUND_TO_MINOR,
  WITHHOLDING_YEAR_START_MONTH,
} from './rules/presets/withholding-in';

export interface WithholdingPlan {
  kind: 'tds' | 'tcs';
  ledgerId: string;
  narration: string;
  amountMinor: bigint;
  entry: Omit<typeof acWithholdingEntry.$inferInsert, 'voucherId'>;
}

const ENTRY_LIST: ListQueryConfig = {
  fields: {
    entryDate: acWithholdingEntry.entryDate,
    sectionCode: acWithholdingEntry.sectionCode,
    kind: acWithholdingEntry.kind,
  },
  searchFields: ['sectionCode'],
  defaultSort: { field: 'entryDate', direction: 'desc' },
};

/** TDS and TCS: which section applies on a date, what the year already holds, and what to post. */
@Injectable()
export class WithholdingService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
  ) {}

  listSections(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) =>
      (
        await db
          .select()
          .from(acWithholdingSection)
          .orderBy(
            asc(acWithholdingSection.code),
            desc(acWithholdingSection.effectiveFrom),
          )
      ).map((s) => ({
        ...s,
        singleThresholdMinor: s.singleThresholdMinor?.toString() ?? null,
        annualThresholdMinor: s.annualThresholdMinor?.toString() ?? null,
        roundToMinor: s.roundToMinor.toString(),
      })),
    );
  }

  /** Adds the sample sections; safe to run again, and never changes the rate or limits of a row that exists. */
  install(tenant: TenantContext, dto: InstallWithholdingDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      for (const id of [dto.tdsLedgerId, dto.tcsLedgerId]) {
        const [ledger] = await db
          .select({ id: acLedger.id })
          .from(acLedger)
          .where(eq(acLedger.id, id));
        if (!ledger) throw new BadRequestException('Ledger not found');
      }
      const added = await db
        .insert(acWithholdingSection)
        .values(
          WITHHOLDING_PRESETS.map((p) => ({
            ...p,
            currency: 'INR',
            roundToMinor: BigInt(WITHHOLDING_ROUND_TO_MINOR),
            ledgerId: p.kind === 'tds' ? dto.tdsLedgerId : dto.tcsLedgerId,
            singleThresholdMinor: p.singleThresholdMinor
              ? BigInt(p.singleThresholdMinor)
              : null,
            annualThresholdMinor: p.annualThresholdMinor
              ? BigInt(p.annualThresholdMinor)
              : null,
          })),
        )
        .onConflictDoNothing()
        .returning({ id: acWithholdingSection.id });
      // Sections added before the no-PAN rate was known get it now; nothing else about them changes.
      for (const p of WITHHOLDING_PRESETS)
        await db
          .update(acWithholdingSection)
          .set({ noPanRateBp: p.noPanRateBp })
          .where(
            and(
              eq(acWithholdingSection.code, p.code),
              eq(acWithholdingSection.effectiveFrom, p.effectiveFrom),
              eq(acWithholdingSection.rateBp, p.rateBp),
              isNull(acWithholdingSection.noPanRateBp),
            ),
          );
      return { added: added.length };
    });
  }

  async listEntries(tenant: TenantContext, q: ListQueryDto) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const page = await listAndCount(db, acWithholdingEntry, q, ENTRY_LIST, [
        sql`NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acWithholdingEntry.voucherId})`,
        ...(scope === null
          ? []
          : [
              inArray(
                acWithholdingEntry.voucherId,
                db
                  .select({ id: acVoucher.id })
                  .from(acVoucher)
                  .where(inArray(acVoucher.branchId, [...scope])),
              ),
            ]),
      ]);
      const names = new Map(
        (
          await db.select({ id: acParty.id, name: acParty.name }).from(acParty)
        ).map((p) => [p.id, p.name]),
      );
      return {
        ...page,
        rows: page.rows.map((e) => ({
          ...e,
          party: names.get(e.partyId) ?? '',
          baseMinor: e.baseMinor.toString(),
          liableBaseMinor: e.liableBaseMinor.toString(),
          certificateBaseMinor: e.certificateBaseMinor.toString(),
          advanceOffsetMinor: e.advanceOffsetMinor.toString(),
          amountMinor: e.amountMinor.toString(),
        })),
      };
    });
  }

  /**
   * Works out the tax inside the posting transaction. The party and section are locked until it commits, so
   * two bills posted at once cannot both slip under the yearly limit.
   */
  async plan(
    tx: NodePgDatabase,
    a: {
      sectionCode: string;
      kind: 'tds' | 'tcs';
      partyId: string;
      date: string;
      currency: string;
      baseMinor: bigint;
      /** Money paid ahead of a bill. A later bill does not count it again. */
      onAdvance?: boolean;
      /** The voucher of this same request, when it is being replayed. */
      idempotencyKey: string;
    },
  ): Promise<WithholdingPlan> {
    const [section] = await tx
      .select()
      .from(acWithholdingSection)
      .where(
        and(
          eq(acWithholdingSection.code, a.sectionCode),
          eq(acWithholdingSection.isActive, true),
          lte(acWithholdingSection.effectiveFrom, a.date),
        ),
      )
      .orderBy(desc(acWithholdingSection.effectiveFrom))
      .limit(1);
    if (!section || section.kind !== a.kind)
      throw new BadRequestException(
        `No ${a.kind.toUpperCase()} section ${a.sectionCode} applies on ${a.date}`,
      );
    if (section.currency !== a.currency)
      throw new BadRequestException(
        `Section ${a.sectionCode} is set in ${section.currency}`,
      );
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(current_schema() || ${a.partyId} || ${a.sectionCode}, 0))`,
    );
    const year = yearStart(a.date, WITHHOLDING_YEAR_START_MONTH);
    // Cancelled documents and this request itself do not count.
    const [sums] = await tx
      .select({
        base: sql<string>`coalesce(sum(${acWithholdingEntry.baseMinor}), 0)::text`,
        taxed: sql<string>`coalesce(sum(${acWithholdingEntry.liableBaseMinor}), 0)::text`,
        ahead: sql<string>`coalesce(sum(CASE WHEN ${acWithholdingEntry.onAdvance} THEN ${acWithholdingEntry.baseMinor} ELSE -${acWithholdingEntry.advanceOffsetMinor} END), 0)::text`,
      })
      .from(acWithholdingEntry)
      .where(
        and(
          eq(acWithholdingEntry.partyId, a.partyId),
          eq(acWithholdingEntry.sectionCode, a.sectionCode),
          eq(acWithholdingEntry.yearStart, year),
          sql`NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acWithholdingEntry.voucherId})`,
          sql`NOT EXISTS (SELECT 1 FROM ac_vouchers v WHERE v.id = ${acWithholdingEntry.voucherId} AND v.idempotency_key = ${a.idempotencyKey})`,
        ),
      );
    const ahead = a.onAdvance ? 0n : BigInt(sums.ahead);
    const offset =
      ahead < a.baseMinor ? (ahead > 0n ? ahead : 0n) : a.baseMinor;
    const base = a.baseMinor - offset;
    const due = liableBase(
      section,
      base,
      BigInt(sums.base),
      BigInt(sums.taxed),
    );
    const hasPan = await this.hasPan(tx, a.partyId);
    const rateBp = rateFor(section, hasPan);
    // A lower rate certificate is granted against a PAN, so it is no use without one.
    const certificate = hasPan ? await this.certificate(tx, a) : undefined;
    const lowered =
      certificate && certificate.left < due ? certificate.left : due;
    const atLower = certificate ? lowered : 0n;
    const amountMinor = withheld(
      [
        { base: due - atLower, rateBp },
        { base: atLower, rateBp: certificate?.rateBp ?? 0 },
      ],
      a.currency,
      section.roundToMinor,
    );
    return {
      kind: a.kind,
      ledgerId: section.ledgerId,
      narration: `${a.kind.toUpperCase()} ${section.code}`,
      amountMinor,
      entry: {
        partyId: a.partyId,
        sectionCode: section.code,
        kind: a.kind,
        entryDate: a.date,
        yearStart: year,
        baseMinor: base,
        onAdvance: !!a.onAdvance,
        advanceOffsetMinor: offset,
        rateBp,
        liableBaseMinor: due,
        amountMinor,
        currency: a.currency,
        certificateId: atLower > 0n ? certificate!.id : null,
        certificateBaseMinor: atLower,
      },
    };
  }

  /** The section last used for a party, so the next document does not go out without it by mistake. */
  async lastSection(
    tenant: TenantContext,
    partyId: string,
    kind: 'tds' | 'tcs',
  ) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ code: acWithholdingEntry.sectionCode })
        .from(acWithholdingEntry)
        .where(
          and(
            eq(acWithholdingEntry.partyId, partyId),
            eq(acWithholdingEntry.kind, kind),
          ),
        )
        .orderBy(desc(acWithholdingEntry.entryDate))
        .limit(1),
    );
    return { sectionCode: row?.code ?? null };
  }

  /** Whether the party's PAN is known: recorded on its own, or inside its GSTIN. */
  private async hasPan(tx: NodePgDatabase, partyId: string): Promise<boolean> {
    const [row] = await tx
      .select({ taxId: acParty.taxId, pan: acPartyPan.partyId })
      .from(acParty)
      .leftJoin(acPartyPan, eq(acPartyPan.partyId, acParty.id))
      .where(eq(acParty.id, partyId));
    return !!row?.pan || isGstin(row?.taxId);
  }

  /** A lower-rate certificate in force, and how much of its limit is unused. Held under the plan's lock. */
  private async certificate(
    tx: NodePgDatabase,
    a: {
      partyId: string;
      sectionCode: string;
      date: string;
      currency: string;
      idempotencyKey: string;
    },
  ) {
    const [row] = await tx
      .select()
      .from(acWithholdingCertificate)
      .where(
        and(
          eq(acWithholdingCertificate.partyId, a.partyId),
          eq(acWithholdingCertificate.sectionCode, a.sectionCode),
          eq(acWithholdingCertificate.currency, a.currency),
          lte(acWithholdingCertificate.validFrom, a.date),
          gte(acWithholdingCertificate.validTo, a.date),
        ),
      )
      .orderBy(desc(acWithholdingCertificate.validFrom))
      .limit(1);
    if (!row) return undefined;
    const [used] = await tx
      .select({
        n: sql<string>`coalesce(sum(${acWithholdingEntry.certificateBaseMinor}), 0)::text`,
      })
      .from(acWithholdingEntry)
      .where(
        and(
          eq(acWithholdingEntry.certificateId, row.id),
          sql`NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acWithholdingEntry.voucherId})`,
          sql`NOT EXISTS (SELECT 1 FROM ac_vouchers v WHERE v.id = ${acWithholdingEntry.voucherId} AND v.idempotency_key = ${a.idempotencyKey})`,
        ),
      );
    const left = row.limitMinor - BigInt(used.n);
    return { id: row.id, rateBp: row.rateBp, left: left > 0n ? left : 0n };
  }

  async record(tx: NodePgDatabase, voucherId: string, plan: WithholdingPlan) {
    await tx.insert(acWithholdingEntry).values({ ...plan.entry, voucherId });
  }
}
