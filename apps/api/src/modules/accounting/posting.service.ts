import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { AuditLogService } from '../../core/common/audit-log.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { EventsService } from '../../core/events/events.service';
import { BranchAccessService, BranchesService, inScope } from '../../core/org';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { assertNotBackdated } from './backdating-check';
import { todayUtc } from './clock';
import { assertIrnCancellable } from './irn-check';
import { assertBankAccounts } from './bank-check';
import { assertCashStaysPositive } from './cash-guard';
import { assertCostCentres } from './cost-centre-check';
import { acLineCostCentre } from './entities/cost-centre';
import {
  BillRuleError,
  billDirection,
  normalizeBillNo,
  resolveDocumentDate,
  resolveDueDate,
} from './domain/bill';
import {
  PeriodLockedError,
  assertOpen,
  rangeHolding,
} from './domain/period-lock';
import {
  VoucherRuleError,
  requestHash,
  reverseLines,
  validateVoucher,
  type DraftLine,
  type TaxLineDraft,
} from './domain/voucher';
import { acBill } from './entities/bill';
import { acLedger } from './entities/ledger';
import { ledgerRefusal } from './domain/ledger-rules';
import { reversalDate, reversalRefusal } from './domain/reversal';
import { acParty } from './entities/party';
import { acPeriodLock } from './entities/period-lock';
import { acSeries } from './entities/series';
import { acVoucherType } from './entities/voucher-type';
import { acSettings, acVoucher, acVoucherLine } from './entities/voucher';
import { acTaxCode } from './entities/tax-code';
import { acTaxDocument, acTaxDocumentItem, acTaxLine } from './entities/tax';
import type { TaxDocumentDraft } from './tax-documents.service';
import { SeriesService } from './series.service';

export interface PostVoucherInput {
  voucherTypeId: string;
  seriesId?: string;
  voucherDate: string;
  currency: string;
  narration?: string;
  reference?: string;
  instrumentNo?: string;
  instrumentDate?: string;
  lines: readonly DraftLine[];
  idempotencyKey: string;
  /** The document in another module this voucher was posted for, so it can link back to it. */
  source?: { type: string; id: string };
  reversalOfId?: string;
  /** A year-end closing journal (ADR 0099): left out of profit and loss. A reversal of one is closing too. */
  closing?: boolean;
  /** Optional branch (ADR 0091). A reversal inherits the original's branch and is not re-validated. */
  branchId?: string;
  /** Tax per item and component, computed by the caller; written with the voucher (T-178). */
  taxLines?: readonly TaxLineDraft[];
  /** What a tax return needs to know about the document; written with the voucher. */
  taxDocument?: TaxDocumentDraft;
  /** Runs in the posting transaction once a new voucher exists, not on a replay. */
  afterPost?: (tx: NodePgDatabase, voucher: PostedVoucher) => Promise<void>;
  actorId?: string;
}

export type PostedVoucher = typeof acVoucher.$inferSelect;
export type PostedLine = typeof acVoucherLine.$inferSelect;
export type PostedBill = typeof acBill.$inferSelect;
export interface PostResult {
  voucher: PostedVoucher;
  lines: PostedLine[];
  /** Bills this voucher created (a replay returns the stored ones). */
  bills: PostedBill[];
  /** True when the idempotency key had already posted this exact request; nothing new was written. */
  replayed: boolean;
}
import { assertNoLiveNotes, assertNotesWithin } from './note-source';

/**
 * The ONLY writer of ac_vouchers and ac_voucher_lines (skills/post-voucher). Everything happens in one
 * transaction: idempotency, number issue, header, lines and the outbox event commit or roll back together,
 * and the database re-checks balance and immutability at commit.
 */
@Injectable()
export class PostingService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly series: SeriesService,
    private readonly events: EventsService,
    private readonly audit: AuditLogService,
    private readonly branches: BranchesService,
    private readonly access: BranchAccessService,
    private readonly clock: TenantClock,
  ) {}

  async post(
    tenant: TenantContext,
    input: PostVoucherInput,
  ): Promise<PostResult> {
    // A user limited to some branches must name one of them (ADR 0092). Event handlers use postWithin and have no user.
    await this.access.assertCanPost(tenant, input.branchId);
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction((tx) =>
        this.postWithin(tx, {
          ...input,
          actorId: input.actorId ?? tenant.userId,
        }),
      ),
    );
    await this.auditPosted(tenant, result, input.reversalOfId);
    return result;
  }

  /**
   * Records who posted. The audit store is another database transaction, so call this after the commit; the
   * outbox event inside the transaction is the record that is atomic with the voucher. Ids only, never amounts.
   */
  async auditPosted(
    tenant: TenantContext,
    result: PostResult,
    reversalOfId?: string,
  ): Promise<void> {
    if (result.replayed) return;
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: reversalOfId
        ? 'accounting.voucher.reversed'
        : 'accounting.voucher.posted',
      metadata: {
        voucherId: result.voucher.id,
        number: result.voucher.number,
        reversalOfId,
      },
    });
  }

  /** Reverses a posted voucher by posting the same lines on opposite sides. A reversal cannot be reversed. */
  async reverse(
    tenant: TenantContext,
    voucherId: string,
    input: { voucherDate?: string; narration?: string; idempotencyKey: string },
  ): Promise<PostResult> {
    const original = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [v] = await db
        .select()
        .from(acVoucher)
        .where(eq(acVoucher.id, voucherId));
      if (!v) throw new NotFoundException('Voucher not found');
      const lines = await db
        .select()
        .from(acVoucherLine)
        .where(eq(acVoucherLine.voucherId, voucherId))
        .orderBy(asc(acVoucherLine.lineNo));
      const [already] = await db
        .select({ key: acVoucher.idempotencyKey })
        .from(acVoucher)
        .where(eq(acVoucher.reversalOfId, voucherId));
      const shares = await db
        .select()
        .from(acLineCostCentre)
        .where(eq(acLineCostCentre.voucherId, voucherId));
      return { v, lines, shares, reversedByKey: already?.key };
    });
    // A voucher outside the user's branches does not exist for them, so it reads as not found.
    if (!inScope(await this.access.scope(tenant), original.v.branchId))
      throw new NotFoundException('Voucher not found');
    if (original.v.reversalOfId)
      throw new ConflictException(
        'A reversal voucher cannot be reversed; post a new voucher instead',
      );
    // A retry of the same reversal (same key) returns the stored reversal untouched, whatever the date or the
    // clock says now; a different key means someone else already reversed it.
    if (original.reversedByKey) {
      if (original.reversedByKey !== input.idempotencyKey) {
        throw new ConflictException('This voucher has already been reversed');
      }
      return this.tenantDb.withTenantDb(tenant, async (db) => {
        const [voucher] = await db
          .select()
          .from(acVoucher)
          .where(eq(acVoucher.idempotencyKey, input.idempotencyKey));
        return {
          voucher,
          lines: await this.linesOf(db, voucher.id),
          bills: await this.billsOf(db, voucher.id),
          replayed: true,
        };
      });
    }
    // Allocations must be undone first; the database enforces this too (race-safe), this gives a clean 409.
    const live = await this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.assertReversibleByHand(db, original.v, input.voucherDate);
      // Only a date someone chose can be too old: the default is today.
      if (input.voucherDate) await assertNotBackdated(db, input.voucherDate);
      return db.execute(sql`SELECT (
        EXISTS (SELECT 1 FROM ac_bills b WHERE b.voucher_id = ${voucherId}::uuid AND ac_net_allocated_to_bill(b.id) > 0)
        OR EXISTS (SELECT 1 FROM ac_voucher_lines l WHERE l.voucher_id = ${voucherId}::uuid
                   AND ac_net_allocated_from_line(l.voucher_id, l.line_no) > 0)
      ) AS live`);
    });
    if ((live.rows[0] as { live: boolean }).live) {
      throw new ConflictException(
        'This voucher has live allocations: reverse them before reversing the voucher',
      );
    }
    const draft: DraftLine[] = original.lines.map((l) => ({
      ledgerId: l.ledgerId,
      side: l.debitMinor > 0n ? 'debit' : 'credit',
      minor: l.debitMinor > 0n ? l.debitMinor : l.creditMinor,
      narration: l.narration,
      costCentres: original.shares
        .filter((s) => s.lineNo === l.lineNo)
        .map((s) => ({
          costCentreId: s.costCentreId,
          minor: s.amountMinor,
        })),
    }));
    return this.post(tenant, {
      voucherTypeId: original.v.voucherTypeId,
      voucherDate:
        input.voucherDate ??
        reversalDate(original.v.voucherDate, await this.clock.today(tenant)),
      currency: original.v.currency,
      narration: input.narration ?? `Reversal of ${original.v.number}`,
      lines: reverseLines(draft),
      idempotencyKey: input.idempotencyKey,
      reversalOfId: original.v.id,
      branchId: original.v.branchId ?? undefined,
      closing: original.v.isClosing || undefined,
    });
  }

  /** The rules for a person reversing a voucher; a module undoing its own document keeps its own. */
  private async assertReversibleByHand(
    db: Pick<NodePgDatabase, 'select'>,
    v: PostedVoucher,
    voucherDate?: string,
  ) {
    const refusal = reversalRefusal(v);
    if (refusal) throw new ConflictException(refusal);
    if (voucherDate && voucherDate < v.voucherDate)
      throw new BadRequestException(
        `A reversal cannot be dated before the voucher it reverses (${v.voucherDate})`,
      );
    await assertIrnCancellable(db, v.id);
  }

  /**
   * Reverses a voucher inside the caller's transaction, for a document that returns stock and money together
   * (a retail return). Same rules as `reverse`: a reversal cannot be reversed, live allocations block it, and a
   * repeat with the same key returns the stored reversal. Never call it outside `db.transaction`.
   */
  async reverseWithin(
    tx: NodePgDatabase,
    voucherId: string,
    input: {
      voucherDate?: string;
      narration?: string;
      idempotencyKey: string;
      actorId?: string;
    },
    /** A person asked for it: the rules of the voucher list apply. */
    { byHand = false } = {},
  ): Promise<PostResult> {
    const [v] = await tx
      .select()
      .from(acVoucher)
      .where(eq(acVoucher.id, voucherId));
    if (!v) throw new NotFoundException('Voucher not found');
    if (v.reversalOfId)
      throw new ConflictException(
        'A reversal voucher cannot be reversed; post a new voucher instead',
      );
    const [already] = await tx
      .select({ key: acVoucher.idempotencyKey })
      .from(acVoucher)
      .where(eq(acVoucher.reversalOfId, voucherId));
    if (already && already.key !== input.idempotencyKey)
      throw new ConflictException('This voucher has already been reversed');
    if (byHand && !already)
      await this.assertReversibleByHand(tx, v, input.voucherDate);
    const live = await tx.execute(sql`SELECT (
      EXISTS (SELECT 1 FROM ac_bills b WHERE b.voucher_id = ${voucherId}::uuid AND ac_net_allocated_to_bill(b.id) > 0)
      OR EXISTS (SELECT 1 FROM ac_voucher_lines l WHERE l.voucher_id = ${voucherId}::uuid
                 AND ac_net_allocated_from_line(l.voucher_id, l.line_no) > 0)
    ) AS live`);
    if ((live.rows[0] as { live: boolean }).live)
      throw new ConflictException(
        'This voucher has live allocations: reverse them before reversing the voucher',
      );
    const lines = await tx
      .select()
      .from(acVoucherLine)
      .where(eq(acVoucherLine.voucherId, voucherId))
      .orderBy(asc(acVoucherLine.lineNo));
    const shares = await tx
      .select()
      .from(acLineCostCentre)
      .where(eq(acLineCostCentre.voucherId, voucherId));
    const draft: DraftLine[] = lines.map((l) => ({
      ledgerId: l.ledgerId,
      side: l.debitMinor > 0n ? 'debit' : 'credit',
      minor: l.debitMinor > 0n ? l.debitMinor : l.creditMinor,
      narration: l.narration,
      costCentres: shares
        .filter((c) => c.lineNo === l.lineNo)
        .map((c) => ({ costCentreId: c.costCentreId, minor: c.amountMinor })),
    }));
    return this.postWithin(tx, {
      voucherTypeId: v.voucherTypeId,
      voucherDate: input.voucherDate ?? todayUtc(),
      currency: v.currency,
      narration: input.narration ?? `Reversal of ${v.number}`,
      lines: reverseLines(draft),
      idempotencyKey: input.idempotencyKey,
      reversalOfId: v.id,
      branchId: v.branchId ?? undefined,
      closing: v.isClosing || undefined,
      actorId: input.actorId,
    });
  }

  private async writeTaxDocument(
    tx: NodePgDatabase,
    voucher: PostedVoucher,
    doc: TaxDocumentDraft,
  ) {
    const { items, ...head } = doc;
    await tx.insert(acTaxDocument).values({
      ...head,
      documentNo: head.documentNo ?? voucher.number,
      voucherId: voucher.id,
      documentDate: head.documentDate ?? voucher.voucherDate,
      currency: voucher.currency,
    });
    if (items.length === 0) return;
    const ids = items.flatMap((i) => (i.taxCodeId ? [i.taxCodeId] : []));
    const codes = new Map(
      ids.length
        ? (
            await tx
              .select({ id: acTaxCode.id, rateClass: acTaxCode.rateClass })
              .from(acTaxCode)
              .where(inArray(acTaxCode.id, ids))
          ).map((c) => [c.id, c.rateClass])
        : [],
    );
    await tx.insert(acTaxDocumentItem).values(
      items.map((i) => ({
        ...i,
        voucherId: voucher.id,
        currency: voucher.currency,
        rateClass: i.taxCodeId ? codes.get(i.taxCodeId) : null,
      })),
    );
    if (doc.originalVoucherId && doc.kind !== 'sales')
      await assertNotesWithin(tx, doc.originalVoucherId);
  }

  /**
   * Posts inside the caller's transaction (event handlers use this so the voucher is exactly-once with the
   * handler's own writes). Never call it outside `db.transaction`.
   */
  async postWithin(
    tx: NodePgDatabase,
    input: PostVoucherInput,
  ): Promise<PostResult> {
    // Serialise every attempt with the same key (per tenant schema) so a double submit cannot post twice.
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':ac-idem:' || ${input.idempotencyKey}))`,
    );

    const draft = [...input.lines];
    const narration = input.narration ?? '';
    const hash = requestHash({ ...input, narration, lines: draft });
    const [existing] = await tx
      .select()
      .from(acVoucher)
      .where(eq(acVoucher.idempotencyKey, input.idempotencyKey));
    if (existing) {
      if (existing.requestHash !== hash) {
        throw new ConflictException(
          'This idempotency key was already used for a different voucher',
        );
      }
      return {
        voucher: existing,
        lines: await this.linesOf(tx, existing.id),
        bills: await this.billsOf(tx, existing.id),
        replayed: true,
      };
    }

    let total: bigint;
    try {
      ({ total } = validateVoucher(draft));
    } catch (e) {
      if (e instanceof VoucherRuleError)
        throw new BadRequestException(e.message);
      throw e;
    }

    const [settings] = await tx.select().from(acSettings).for('share');
    if (!settings?.baseCurrency)
      throw new ConflictException(
        'Set the accounting base currency before posting',
      );
    if (settings.baseCurrency !== input.currency) {
      throw new BadRequestException(
        `Currency must be the base currency ${settings.baseCurrency}`,
      );
    }
    // After the idempotency replay above: a retry of a voucher posted before the lock still replays.
    // The year-end journal is the one voucher a lock lets through (the database agrees).
    try {
      if (!input.closing) assertOpen(input.voucherDate, settings.lockedThrough);
      const held = rangeHolding(
        input.voucherDate,
        await tx
          .select()
          .from(acPeriodLock)
          .where(isNull(acPeriodLock.unlockedAt)),
      );
      if (held && !input.closing) {
        throw new PeriodLockedError(
          `The period ${held.fromDate} to ${held.toDate} is locked: a voucher cannot be dated ${input.voucherDate}`,
        );
      }
    } catch (e) {
      if (e instanceof PeriodLockedError)
        throw new ConflictException(e.message);
      throw e;
    }

    const [type] = await tx
      .select()
      .from(acVoucherType)
      .where(eq(acVoucherType.id, input.voucherTypeId));
    if (!type) throw new NotFoundException('Voucher type not found');
    // A deactivated type stops new vouchers but must never block correcting one already posted under it.
    if (!type.isActive && !input.reversalOfId) {
      throw new BadRequestException('Voucher type is inactive');
    }
    const series = await this.pickSeries(tx, type.id, input.seriesId);

    const ledgerIds = [...new Set(draft.map((l) => l.ledgerId))];
    const found = await tx
      .select({
        id: acLedger.id,
        nature: acLedger.nature,
        name: acLedger.name,
        isActive: acLedger.isActive,
        requiresCostCentre: acLedger.requiresCostCentre,
        requiresBranch: acLedger.requiresBranch,
      })
      .from(acLedger)
      .where(inArray(acLedger.id, ledgerIds));
    if (found.length !== ledgerIds.length)
      throw new NotFoundException('A ledger on the voucher was not found');

    if (input.reversalOfId) await assertNoLiveNotes(tx, input.reversalOfId);

    // A reversal inherits its original's branch, which may since have been deactivated: do not re-check it.
    if (input.branchId && !input.reversalOfId) {
      await this.branches.assertUsable(tx, [input.branchId]);
    }

    // With one branch there is nothing to choose. A reversal keeps its original's branch, even an empty one.
    const branchId =
      input.branchId ??
      (input.reversalOfId ? undefined : await this.branches.soleActiveId(tx));
    // A reversal must stay possible even after an account was closed to a branch.
    if (!input.reversalOfId) await assertBankAccounts(tx, ledgerIds, branchId);

    // Corrections and the year-end close must stay possible whatever a ledger is set to now.
    if (!input.reversalOfId && !input.closing) {
      const refusal = ledgerRefusal(found, draft, branchId);
      if (refusal) throw new BadRequestException(refusal);
    }

    await assertCostCentres(tx, draft, {
      natures: settings.costCentreNatures,
      ledgers: found,
      isReversal: Boolean(input.reversalOfId),
    });

    // A reversal or the year-end close must stay possible whatever the balance.
    if (settings.blockNegativeCash && !input.reversalOfId && !input.closing)
      await assertCashStaysPositive(tx, draft, input.voucherDate);

    const billPlans = await this.planBills(tx, draft, input);

    const issued = await this.series.issueNumber(
      tx,
      series.id,
      input.voucherDate,
    );
    const [voucher] = await tx
      .insert(acVoucher)
      .values({
        voucherTypeId: type.id,
        seriesId: series.id,
        periodKey: issued.periodKey,
        numberValue: issued.value,
        number: issued.formatted,
        voucherDate: input.voucherDate,
        narration,
        reference: input.reference?.trim() || null,
        instrumentNo: input.instrumentNo?.trim() || null,
        instrumentDate: input.instrumentDate ?? null,
        currency: input.currency,
        totalMinor: total,
        idempotencyKey: input.idempotencyKey,
        requestHash: hash,
        reversalOfId: input.reversalOfId ?? null,
        branchId: branchId ?? null,
        isClosing: input.closing ?? false,
        sourceType: input.source?.type ?? null,
        sourceId: input.source?.id ?? null,
        createdBy: input.actorId ?? null,
      })
      .returning();
    const lines = await tx
      .insert(acVoucherLine)
      .values(
        draft.map((l, i) => ({
          voucherId: voucher.id,
          lineNo: i + 1,
          ledgerId: l.ledgerId,
          debitMinor: l.side === 'debit' ? l.minor : 0n,
          creditMinor: l.side === 'credit' ? l.minor : 0n,
          currency: input.currency,
          narration: l.narration ?? '',
        })),
      )
      .returning();
    const shares = draft.flatMap((l, i) =>
      (l.costCentres ?? []).map((c) => ({
        voucherId: voucher.id,
        lineNo: i + 1,
        costCentreId: c.costCentreId,
        amountMinor: c.minor,
        currency: input.currency,
      })),
    );
    if (shares.length) await tx.insert(acLineCostCentre).values(shares);
    if (input.taxDocument)
      await this.writeTaxDocument(tx, voucher, input.taxDocument);
    await input.afterPost?.(tx, voucher);
    if (input.taxLines?.length) {
      await tx.insert(acTaxLine).values(
        input.taxLines.map((t) => ({
          voucherId: voucher.id,
          itemNo: t.itemNo,
          taxCodeId: t.taxCodeId,
          rateId: t.rateId,
          component: t.component,
          label: t.label,
          rateBp: t.rateBp,
          supply: t.supply,
          direction: t.direction,
          recoverable: t.recoverable,
          roundingMode: t.roundingMode ?? null,
          baseMinor: t.baseMinor,
          amountMinor: t.amountMinor,
          currency: input.currency,
          ledgerId: t.ledgerId,
        })),
      );
    }
    const bills = billPlans.length
      ? await tx
          .insert(acBill)
          .values(
            billPlans.map((b) => ({
              ...b,
              billNo: b.billNo ?? issued.formatted,
              voucherId: voucher.id,
              billDate: input.voucherDate,
              currency: input.currency,
            })),
          )
          .returning()
      : [];
    for (const b of bills) {
      await this.events.publish(tx, {
        type: 'accounting.bill.created',
        payload: {
          billId: b.id,
          partyId: b.partyId,
          direction: b.direction,
          voucherId: voucher.id,
        },
        actorId: input.actorId,
      });
    }
    await this.events.publish(tx, {
      type: input.reversalOfId
        ? 'accounting.voucher.reversed'
        : 'accounting.voucher.posted',
      payload: {
        voucherId: voucher.id,
        voucherTypeId: type.id,
        reversalOfId: input.reversalOfId ?? null,
        sourceType: input.source?.type ?? null,
        sourceId: input.source?.id ?? null,
      },
      actorId: input.actorId,
    });
    return {
      voucher,
      lines: lines.sort((a, b) => a.lineNo - b.lineNo),
      bills,
      replayed: false,
    };
  }

  /** The lines of a posted voucher, for a module that posts a document against it (a retail return). */
  linesWithin(tx: NodePgDatabase, voucherId: string) {
    return this.linesOf(tx, voucherId);
  }

  private billsOf(tx: NodePgDatabase, voucherId: string) {
    return tx
      .select()
      .from(acBill)
      .where(eq(acBill.voucherId, voucherId))
      .orderBy(asc(acBill.lineNo));
  }

  /**
   * Turns the `bill` blocks of the draft lines into bill rows: the party comes from the line's ledger, the
   * direction from the side, the amount from the line. Nothing about the party is taken from the client.
   */
  private async planBills(
    tx: NodePgDatabase,
    draft: readonly DraftLine[],
    input: PostVoucherInput,
  ) {
    const wanted = draft
      .map((l, i) => ({ l, lineNo: i + 1 }))
      .filter(({ l }) => l.bill);
    if (wanted.length === 0) return [];
    if (input.reversalOfId) {
      throw new BadRequestException('A reversal cannot create bills');
    }
    const ledgerIds = [...new Set(wanted.map(({ l }) => l.ledgerId))];
    const parties = await tx
      .select()
      .from(acParty)
      .where(
        or(
          inArray(acParty.receivableLedgerId, ledgerIds),
          inArray(acParty.payableLedgerId, ledgerIds),
        ),
      );
    return wanted.map(({ l, lineNo }) => {
      const asReceivable = parties.find(
        (p) => p.receivableLedgerId === l.ledgerId,
      );
      const party =
        asReceivable ?? parties.find((p) => p.payableLedgerId === l.ledgerId);
      if (!party) {
        throw new BadRequestException(
          `Line ${lineNo}: a bill must be on a party's receivable or payable ledger`,
        );
      }
      if (!party.isActive) {
        throw new BadRequestException(
          `Line ${lineNo}: the party is inactive and cannot receive new bills`,
        );
      }
      try {
        const direction = billDirection(
          l.side,
          asReceivable ? 'receivable' : 'payable',
        );
        const documentDate = resolveDocumentDate(
          input.voucherDate,
          l.bill!.documentDate,
        );
        return {
          partyId: party.id,
          direction,
          lineNo,
          // null: the bill takes the voucher number, which is issued after the plan is made.
          billNo:
            l.bill!.billNo === undefined
              ? null
              : normalizeBillNo(l.bill!.billNo),
          documentDate,
          dueDate: resolveDueDate(
            documentDate ?? input.voucherDate,
            l.bill!.dueDate,
          ),
          amountMinor: l.minor,
        };
      } catch (e) {
        if (e instanceof BillRuleError) {
          throw new BadRequestException(`Line ${lineNo}: ${e.message}`);
        }
        throw e;
      }
    });
  }

  private linesOf(tx: NodePgDatabase, voucherId: string) {
    return tx
      .select()
      .from(acVoucherLine)
      .where(eq(acVoucherLine.voucherId, voucherId))
      .orderBy(asc(acVoucherLine.lineNo));
  }

  private async pickSeries(
    tx: NodePgDatabase,
    typeId: string,
    seriesId?: string,
  ) {
    const [row] = seriesId
      ? await tx.select().from(acSeries).where(eq(acSeries.id, seriesId))
      : await tx
          .select()
          .from(acSeries)
          .where(
            and(
              eq(acSeries.voucherTypeId, typeId),
              eq(acSeries.isDefault, true),
            ),
          );
    if (!row) {
      if (seriesId) throw new NotFoundException('Series not found');
      throw new ConflictException('The voucher type has no default series');
    }
    if (row.voucherTypeId !== typeId)
      throw new BadRequestException(
        'The series does not belong to the voucher type',
      );
    if (!row.isActive) {
      throw new BadRequestException(
        'Series is inactive: activate it or choose another series before posting or reversing',
      );
    }
    return row;
  }
}
