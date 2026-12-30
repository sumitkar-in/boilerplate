import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, count, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { AuditLogService } from '../../core/common/audit-log.service';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { scopeCondition } from './branch-scope';
import { addDays } from './domain/credit';
import { itcRoom, unpaidCredit } from './domain/itc';
import type { ItcQueryDto, ItcReclaimDto, ItcReverseDto } from './dto/itc.dto';
import { acBill } from './entities/bill';
import { acItcAdjustment } from './entities/itc';
import { acLedger } from './entities/ledger';
import { acTaxLine, acTaxSettings } from './entities/tax';
import { acVoucher } from './entities/voucher';
import { acVoucherDraft } from './entities/voucher-draft';
import { acVoucherType } from './entities/voucher-type';
import { itcRulesFor } from './rules/presets/itc-in';
import { VoucherDraftsService } from './voucher-drafts.service';

type Line = typeof acTaxLine.$inferSelect;

/** Claimable input tax on a voucher that still stands. */
const claimable = and(
  eq(acTaxLine.direction, 'input'),
  eq(acTaxLine.recoverable, 'full'),
  sql`NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acTaxLine.voucherId} OR (r.id = ${acTaxLine.voucherId} AND r.reversal_of_id IS NOT NULL))`,
);

const billDate = sql`COALESCE(${acBill.documentDate}, ${acBill.billDate})`;
const outstanding = sql`(${acBill.amountMinor} - ac_net_allocated_to_bill(${acBill.id}))`;
const supplierBill = and(
  eq(acBill.direction, 'payable'),
  sql`NOT EXISTS (SELECT 1 FROM ac_tax_documents d WHERE d.voucher_id = ${acBill.voucherId} AND d.reverse_charge)`,
);
const unpaidSince = (cutoff: string) =>
  sql`EXISTS (SELECT 1 FROM ${acBill} WHERE ${acBill.voucherId} = ${acTaxLine.voucherId} AND ${billDate} < ${cutoff} AND ${outstanding} > 0 AND ${supplierBill})`;

/** Input tax credit given back and taken again, beside the tax lines that stay as posted (ADR 0141). */
@Injectable()
export class ItcService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly drafts: VoucherDraftsService,
    private readonly access: BranchAccessService,
    private readonly audit: AuditLogService,
    private readonly clock: TenantClock,
  ) {}

  async list(tenant: TenantContext, q: ItcQueryDto) {
    const scope = await this.access.scope(tenant);
    const { limit = 50, offset = 0 } = q;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [settings] = await db.select().from(acTaxSettings);
      const today = await this.clock.today(tenant);
      const rule = itcRulesFor(settings?.country, today);
      const cutoff = rule && addDays(today, -rule.unpaidDays);
      const where = and(
        claimable,
        q.unpaid === 'true'
          ? cutoff
            ? unpaidSince(cutoff)
            : sql`false`
          : undefined,
        scopeCondition(acVoucher.branchId, scope),
        q.from ? gte(acVoucher.voucherDate, q.from) : undefined,
        q.to ? lte(acVoucher.voucherDate, q.to) : undefined,
      );
      const [{ n }] = await db
        .select({ n: count() })
        .from(acTaxLine)
        .innerJoin(acVoucher, eq(acVoucher.id, acTaxLine.voucherId))
        .where(where);
      const found = await db
        .select({
          line: acTaxLine,
          number: acVoucher.number,
          date: acVoucher.voucherDate,
        })
        .from(acTaxLine)
        .innerJoin(acVoucher, eq(acVoucher.id, acTaxLine.voucherId))
        .where(where)
        .orderBy(desc(acVoucher.voucherDate), acTaxLine.id)
        .limit(limit)
        .offset(offset);
      const live = await this.live(
        db,
        found.map((f) => f.line),
      );
      const bills = await this.billsOf(
        db,
        found.map((f) => f.line.voucherId),
      );
      const rows = found.map(({ line, number, date }) => {
        const room = itcRoom(line.amountMinor, live.get(line.id) ?? []);
        const bill = bills.get(line.voucherId);
        const overdue = !!cutoff && !!bill && bill.date < cutoff;
        return {
          id: line.id,
          number,
          date,
          component: line.label,
          currency: line.currency,
          amountMinor: line.amountMinor.toString(),
          giveBackMinor: (overdue
            ? unpaidCredit({
                lineMinor: line.amountMinor,
                outstandingMinor: bill.outstanding,
                billMinor: bill.amount,
                givenBackMinor: room.reversedMinor - room.reclaimedMinor,
              })
            : 0n
          ).toString(),
          ...Object.fromEntries(
            Object.entries(room).map(([k, v]) => [k, v.toString()]),
          ),
        };
      });
      return { rows, total: n, limit, offset };
    });
  }

  reverse(tenant: TenantContext, lineId: string, dto: ItcReverseDto) {
    return this.adjust(tenant, lineId, 'reversal', dto, dto.expenseLedgerId);
  }

  reclaim(tenant: TenantContext, lineId: string, dto: ItcReclaimDto) {
    return this.adjust(tenant, lineId, 'reclaim', dto);
  }

  private async adjust(
    tenant: TenantContext,
    lineId: string,
    kind: 'reversal' | 'reclaim',
    dto: ItcReclaimDto,
    expense?: string,
  ) {
    const amount = BigInt(dto.amountMinor);
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':ac-itc:' || ${lineId}))`,
        );
        const [prior] = await tx
          .select()
          .from(acItcAdjustment)
          .where(eq(acItcAdjustment.clientKey, dto.idempotencyKey));
        if (prior) {
          if (
            prior.taxLineId !== lineId ||
            prior.kind !== kind ||
            prior.amountMinor !== amount
          )
            throw new ConflictException('This key was used for something else');
          return { id: prior.id, draftId: prior.draftId, replayed: true };
        }
        const [found] = await tx
          .select({ line: acTaxLine, branchId: acVoucher.branchId })
          .from(acTaxLine)
          .innerJoin(acVoucher, eq(acVoucher.id, acTaxLine.voucherId))
          .where(and(eq(acTaxLine.id, lineId), claimable));
        const { line, branchId } = assertFound(found, 'Input tax line');
        const live = (await this.live(tx, [line])).get(lineId) ?? [];
        const room = itcRoom(line.amountMinor, live);
        const left =
          kind === 'reversal' ? room.reversibleMinor : room.reclaimableMinor;
        if (amount > left)
          throw new ConflictException(
            `Only ${left} (minor units) of this line can be ${kind === 'reversal' ? 'reversed' : 'reclaimed'}`,
          );
        const expenseLedgerId =
          expense ?? (await this.reversedInto(tx, lineId));
        await this.assertExpense(tx, expenseLedgerId);
        const [type] = await tx
          .select({ id: acVoucherType.id })
          .from(acVoucherType)
          .where(
            and(
              eq(acVoucherType.kind, 'journal'),
              eq(acVoucherType.isActive, true),
            ),
          )
          .orderBy(acVoucherType.code)
          .limit(1);
        if (!type)
          throw new ConflictException('Set up a journal voucher type first');
        const [debit, credit] =
          kind === 'reversal'
            ? [expenseLedgerId, line.ledgerId]
            : [line.ledgerId, expenseLedgerId];
        const minor = amount.toString();
        const moved = await this.drafts.moveWithin(tenant, tx, 'journal', {
          voucherTypeId: type.id,
          voucherDate: dto.date,
          currency: line.currency,
          branchId: branchId ?? undefined,
          clientKey: `itc:${dto.idempotencyKey}`,
          narration: `ITC ${kind}: ${dto.reason}`,
          lines: [
            { ledgerId: debit, side: 'debit', minor },
            { ledgerId: credit, side: 'credit', minor },
          ],
        });
        const [row] = await tx
          .insert(acItcAdjustment)
          .values({
            taxLineId: lineId,
            kind,
            amountMinor: amount,
            currency: line.currency,
            reason: dto.reason,
            adjustmentDate: dto.date,
            expenseLedgerId,
            draftId: moved.id,
            createdBy: tenant.userId,
            clientKey: dto.idempotencyKey,
          })
          .returning();
        return {
          id: row.id,
          draftId: moved.id,
          posted: Boolean(moved.posted),
          replayed: false,
        };
      }),
    );
    if (!result.replayed)
      await this.audit.log({
        tenantId: tenant.tenantId,
        userId: tenant.userId,
        action: `accounting.itc.${kind}`,
        metadata: { taxLineId: lineId, amountMinor: dto.amountMinor },
      });
    return result;
  }

  /** The supplier bill of each voucher, by the supplier's own date; tax the buyer paid itself has no limit. */
  private async billsOf(db: NodePgDatabase, voucherIds: string[]) {
    if (voucherIds.length === 0) return new Map<string, never>();
    const rows = await db
      .select({
        voucherId: acBill.voucherId,
        date: sql<string>`${billDate}::text`,
        amount: acBill.amountMinor,
        outstanding: sql<string>`${outstanding}::text`,
      })
      .from(acBill)
      .where(and(inArray(acBill.voucherId, voucherIds), supplierBill));
    return new Map(
      rows.map((b) => [
        b.voucherId,
        { ...b, outstanding: BigInt(b.outstanding) },
      ]),
    );
  }

  /** Adjustments that still count: not cancelled, and their journal not reversed. */
  private async live(db: NodePgDatabase, lines: Line[]) {
    const out = new Map<
      string,
      Array<{
        kind: 'reversal' | 'reclaim';
        amountMinor: bigint;
        posted: boolean;
      }>
    >();
    if (!lines.length) return out;
    const rows = await db
      .select({
        a: acItcAdjustment,
        status: acVoucherDraft.status,
        // What the journal really moved on the tax ledger, should the draft have been edited.
        moved: sql<
          string | null
        >`(SELECT abs(sum(l.debit_minor - l.credit_minor))::text FROM ac_voucher_lines l JOIN ac_tax_lines t ON t.ledger_id = l.ledger_id WHERE l.voucher_id = ${acVoucherDraft.voucherId} AND t.id = ${acItcAdjustment.taxLineId})`,
      })
      .from(acItcAdjustment)
      .innerJoin(acVoucherDraft, eq(acVoucherDraft.id, acItcAdjustment.draftId))
      .where(
        and(
          inArray(
            acItcAdjustment.taxLineId,
            lines.map((l) => l.id),
          ),
          sql`${acVoucherDraft.status} <> 'cancelled'`,
          sql`NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acVoucherDraft.voucherId})`,
        ),
      );
    for (const { a, status, moved } of rows) {
      const posted = status === 'posted';
      const list = out.get(a.taxLineId) ?? [];
      list.push({
        kind: a.kind,
        amountMinor: posted ? BigInt(moved ?? '0') : a.amountMinor,
        posted,
      });
      out.set(a.taxLineId, list);
    }
    return out;
  }

  private async reversedInto(tx: NodePgDatabase, lineId: string) {
    const [last] = await tx
      .select({ id: acItcAdjustment.expenseLedgerId })
      .from(acItcAdjustment)
      .where(
        and(
          eq(acItcAdjustment.taxLineId, lineId),
          eq(acItcAdjustment.kind, 'reversal'),
        ),
      )
      .orderBy(desc(acItcAdjustment.createdAt))
      .limit(1);
    return assertFound(last, 'Reversal').id;
  }

  private async assertExpense(tx: NodePgDatabase, id: string) {
    const [ledger] = await tx
      .select({ nature: acLedger.nature })
      .from(acLedger)
      .where(eq(acLedger.id, id));
    if (ledger?.nature !== 'expense')
      throw new BadRequestException('Choose an expense ledger');
  }
}
