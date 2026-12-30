import { acVoucherType } from './entities/voucher-type';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BranchAccessService,
  inScope,
  type BranchScope,
  LegalEntitiesService,
} from '../../core/org';
import { branchCondition } from './branch-scope';
import { createHash } from 'node:crypto';
import {
  and,
  asc,
  count,
  eq,
  gt,
  inArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { AuditLogService } from '../../core/common/audit-log.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { EventsService } from '../../core/events/events.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  AllocationRuleError,
  allocationDate,
  assertFits,
  fifoAllocate,
  withReversals,
} from './domain/allocation';
import type {
  AllocateDto,
  AutoAllocateDto,
  ReverseAllocationDto,
} from './dto/allocation.dto';
import type { SettlementsQueryDto } from './dto/bills-query.dto';
import { acBillAllocation } from './entities/allocation';
import { acBill } from './entities/bill';
import { acFxDocument, acFxSettlement } from './entities/fx';
import { acParty } from './entities/party';
import { acVoucher, acVoucherLine } from './entities/voucher';

type Allocation = typeof acBillAllocation.$inferSelect;
type Bill = typeof acBill.$inferSelect;

const toApi = (a: Allocation) => ({
  ...a,
  amountMinor: a.amountMinor.toString(),
});
const hashOf = (...parts: string[]) =>
  createHash('sha256').update(parts.join('\u0000')).digest('hex');

/**
 * Matches settlement lines (receipts, payments) against bills. Everything is append-only: undoing an allocation
 * adds a reversal row. The service takes the same locks as the database trigger, bill first and then the
 * settlement line, so concurrent allocations and a voucher reversal cannot overshoot or race.
 */
@Injectable()
export class AllocationsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly events: EventsService,
    private readonly audit: AuditLogService,
    private readonly access: BranchAccessService,
    private readonly companies: LegalEntitiesService,
    private readonly clock: TenantClock,
  ) {}

  /** How much of each settlement line (an advance, say) has been matched against bills. */
  async settledFrom(
    tx: NodePgDatabase,
    voucherIds: readonly string[],
    lineNo: number,
  ): Promise<Map<string, bigint>> {
    const out = new Map<string, bigint>();
    for (const id of voucherIds)
      out.set(id, await this.netFromLine(tx, id, lineNo));
    return out;
  }

  /** What is still unpaid on the open item each voucher raised; a voucher with none is left out. */
  async outstandingOfVouchers(
    tx: NodePgDatabase,
    voucherIds: readonly string[],
  ): Promise<Map<string, bigint>> {
    const out = new Map<string, bigint>();
    for (const id of voucherIds) {
      const bill = await this.billOfVoucher(tx, id);
      if (bill)
        out.set(id, bill.amountMinor - (await this.netToBill(tx, bill.id)));
    }
    return out;
  }

  /** What is still unpaid on each bill, by bill id: a voucher may have raised several. */
  async outstandingOfBills(
    tx: NodePgDatabase,
    bills: ReadonlyArray<{ id: string; amountMinor: bigint }>,
  ): Promise<Map<string, bigint>> {
    const out = new Map<string, bigint>();
    for (const bill of bills)
      out.set(bill.id, bill.amountMinor - (await this.netToBill(tx, bill.id)));
    return out;
  }

  /** The open item a voucher raised, such as the receivable of a credit sale. */
  async billOfVoucher(tx: NodePgDatabase, voucherId: string) {
    const [row] = await tx
      .select()
      .from(acBill)
      .where(eq(acBill.voucherId, voucherId));
    return row ?? null;
  }

  /**
   * Records an allocation inside a caller's transaction, for a payment it has just posted. The same company and
   * amount rules hold; the database trigger checks them again.
   */
  allocateWithin(
    tx: NodePgDatabase,
    tenant: TenantContext,
    key: string,
    hash: string,
    item: {
      bill: Bill;
      voucherId: string;
      lineNo: number;
      voucherDate: string;
      amount: bigint;
    },
  ) {
    return this.insert(tx, tenant, key, hash, [item]);
  }

  /** A foreign-currency bill carries an exchange difference, so only its own settlement may clear it. */
  private async assertNotForeign(tx: NodePgDatabase, voucherId: string) {
    const [foreign] = await tx
      .select({ id: acFxDocument.voucherId })
      .from(acFxDocument)
      .where(eq(acFxDocument.voucherId, voucherId));
    if (foreign)
      throw new ConflictException(
        'This bill is in a foreign currency: settle it from the foreign currency page',
      );
  }

  /** A foreign payment's voucher holds its exchange difference, so its money cannot be moved to another bill. */
  private async assertNotForeignPayment(tx: NodePgDatabase, voucherId: string) {
    const [foreign] = await tx
      .select({ id: acFxSettlement.voucherId })
      .from(acFxSettlement)
      .where(eq(acFxSettlement.voucherId, voucherId));
    if (foreign)
      throw new ConflictException(
        'This is a foreign currency payment: reverse its voucher and record it again',
      );
  }

  // ---- public operations ------------------------------------------------------------------------------

  async allocate(tenant: TenantContext, billId: string, dto: AllocateDto) {
    const scope = await this.access.scope(tenant);
    const amount = BigInt(dto.amountMinor);
    const hash = hashOf(
      'allocate',
      billId,
      dto.settlementVoucherId,
      String(dto.settlementLineNo),
      dto.amountMinor,
    );
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await this.lockKey(tx, dto.idempotencyKey);
        const stored = await this.replay(tx, dto.idempotencyKey, hash);
        if (stored)
          return { rows: stored, replayed: true, remainder: undefined };
        const { bill, line } = await this.lockPair(
          tx,
          billId,
          dto.settlementVoucherId,
          dto.settlementLineNo,
        );
        await this.assertVisible(tx, scope, [bill.voucherId, line.voucherId]);
        await this.assertNotForeign(tx, bill.voucherId);
        await this.assertNotForeignPayment(tx, line.voucherId);
        const sett = await this.settlementFor(
          tx,
          bill,
          line,
          dto.settlementVoucherId,
        );
        const billLeft = bill.amountMinor - (await this.netToBill(tx, bill.id));
        const lineLeft =
          sett.amount -
          (await this.netFromLine(tx, line.voucherId, line.lineNo));
        try {
          assertFits(amount, billLeft, lineLeft);
        } catch (e) {
          if (e instanceof AllocationRuleError)
            throw new ConflictException(e.message);
          throw e;
        }
        const rows = await this.insert(tx, tenant, dto.idempotencyKey, hash, [
          {
            bill,
            voucherId: line.voucherId,
            lineNo: line.lineNo,
            voucherDate: sett.voucherDate,
            amount,
          },
        ]);
        return { rows, replayed: false, remainder: undefined };
      }),
    );
    await this.after(tenant, result, 'allocated');
    return { allocations: result.rows.map(toApi), replayed: result.replayed };
  }

  /** Fills the party's oldest open bills from the unapplied amount of one settlement line. */
  async autoAllocate(tenant: TenantContext, dto: AutoAllocateDto) {
    const scope = await this.access.scope(tenant);
    const hash = hashOf(
      'auto',
      dto.settlementVoucherId,
      String(dto.settlementLineNo),
    );
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await this.lockKey(tx, dto.idempotencyKey);
        const stored = await this.replay(tx, dto.idempotencyKey, hash);
        if (stored)
          return {
            rows: stored,
            replayed: true,
            remainder: undefined as bigint | undefined,
          };

        const [first] = await tx
          .select()
          .from(acVoucherLine)
          .where(
            and(
              eq(acVoucherLine.voucherId, dto.settlementVoucherId),
              eq(acVoucherLine.lineNo, dto.settlementLineNo),
            ),
          );
        if (!first) throw new NotFoundException('Settlement line not found');
        await this.assertVisible(tx, scope, [first.voucherId]);
        const [party] = await tx
          .select()
          .from(acParty)
          .where(
            or(
              eq(acParty.receivableLedgerId, first.ledgerId),
              eq(acParty.payableLedgerId, first.ledgerId),
            ),
          );
        if (!party)
          throw new BadRequestException('The line is not on a party ledger');
        const direction =
          party.receivableLedgerId === first.ledgerId
            ? 'receivable'
            : 'payable';

        // Lock every candidate bill in id order (the order the reversal trigger uses), then the line.
        const locked = await tx
          .select()
          .from(acBill)
          .where(
            and(eq(acBill.partyId, party.id), eq(acBill.direction, direction)),
          )
          .orderBy(asc(acBill.id))
          .for('update');
        const [line] = await tx
          .select()
          .from(acVoucherLine)
          .where(
            and(
              eq(acVoucherLine.voucherId, dto.settlementVoucherId),
              eq(acVoucherLine.lineNo, dto.settlementLineNo),
            ),
          )
          .for('update');
        await this.assertNotForeignPayment(tx, dto.settlementVoucherId);
        const sett = await this.settlementFor(
          tx,
          { partyId: party.id, direction, currency: first.currency },
          line,
          dto.settlementVoucherId,
        );
        const unapplied =
          sett.amount -
          (await this.netFromLine(tx, line.voucherId, line.lineNo));

        const reversedVouchers = await this.reversedVoucherIds(
          tx,
          locked.map((b) => b.voucherId),
        );
        const visible = await this.visibleVouchers(
          tx,
          scope,
          locked.map((b) => b.voucherId),
        );
        const foreign = locked.length
          ? await tx
              .select({ id: acFxDocument.voucherId })
              .from(acFxDocument)
              .where(
                inArray(
                  acFxDocument.voucherId,
                  locked.map((b) => b.voucherId),
                ),
              )
          : [];
        const foreignVouchers = new Set(foreign.map((f) => f.id));
        const open: Array<{ bill: Bill; outstanding: bigint }> = [];
        for (const bill of locked) {
          if (
            !visible.has(bill.voucherId) ||
            foreignVouchers.has(bill.voucherId) ||
            reversedVouchers.has(bill.voucherId) ||
            bill.currency !== line.currency
          )
            continue;
          const outstanding =
            bill.amountMinor - (await this.netToBill(tx, bill.id));
          // Money of one company never settles another's bill.
          if (
            outstanding > 0n &&
            (await this.sameBooks(tx, [bill.voucherId, line.voucherId]))
          )
            open.push({ bill, outstanding });
        }
        open.sort(
          (a, b) =>
            a.bill.dueDate.localeCompare(b.bill.dueDate) ||
            a.bill.billDate.localeCompare(b.bill.billDate) ||
            a.bill.id.localeCompare(b.bill.id),
        );
        const { allocations, remainder } = fifoAllocate(
          unapplied,
          open.map((o) => ({ id: o.bill.id, outstanding: o.outstanding })),
        );
        const byId = new Map(open.map((o) => [o.bill.id, o.bill]));
        const rows = allocations.length
          ? await this.insert(
              tx,
              tenant,
              dto.idempotencyKey,
              hash,
              allocations.map((a) => ({
                bill: byId.get(a.billId)!,
                voucherId: line.voucherId,
                lineNo: line.lineNo,
                voucherDate: sett.voucherDate,
                amount: a.amount,
              })),
            )
          : [];
        return { rows, replayed: false, remainder };
      }),
    );
    await this.after(tenant, result, 'allocated');
    return {
      allocations: result.rows.map(toApi),
      remainderMinor: result.remainder?.toString(),
      replayed: result.replayed,
    };
  }

  /** The allocations of one bill, each with whether it was undone, so a screen can offer Undo on the live ones. */
  async forBill(tenant: TenantContext, billId: string) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [bill] = await db
        .select({ id: acBill.id, voucherId: acBill.voucherId })
        .from(acBill)
        .where(eq(acBill.id, billId));
      if (!bill) throw new NotFoundException('Bill not found');
      await this.assertVisible(db, scope, [bill.voucherId]);
      const rows = await db
        .select({
          id: acBillAllocation.id,
          settlementVoucherId: acBillAllocation.settlementVoucherId,
          settlementVoucherNumber: acVoucher.number,
          settlementLineNo: acBillAllocation.settlementLineNo,
          amountMinor: acBillAllocation.amountMinor,
          currency: acBillAllocation.currency,
          allocatedOn: acBillAllocation.allocatedOn,
          createdAt: acBillAllocation.createdAt,
          reversalOfId: acBillAllocation.reversalOfId,
        })
        .from(acBillAllocation)
        .innerJoin(
          acVoucher,
          eq(acVoucher.id, acBillAllocation.settlementVoucherId),
        )
        .where(eq(acBillAllocation.billId, billId))
        .orderBy(asc(acBillAllocation.createdAt), asc(acBillAllocation.id));
      return {
        billId,
        allocations: withReversals(rows).map((r) => ({
          ...r,
          amountMinor: r.amountMinor.toString(),
        })),
      };
    });
  }

  /** Undoes an allocation with a mirror row; the original stays on the books. */
  async reverse(tenant: TenantContext, id: string, dto: ReverseAllocationDto) {
    const scope = await this.access.scope(tenant);
    const hash = hashOf('reverse', id);
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await this.lockKey(tx, dto.idempotencyKey);
        const stored = await this.replay(tx, dto.idempotencyKey, hash);
        if (stored)
          return { rows: stored, replayed: true, remainder: undefined };
        const [orig] = await tx
          .select()
          .from(acBillAllocation)
          .where(eq(acBillAllocation.id, id));
        if (!orig) throw new NotFoundException('Allocation not found');
        if (orig.reversalOfId) {
          throw new BadRequestException(
            'A reversal cannot itself be reversed; allocate again instead',
          );
        }
        const { bill } = await this.lockPair(
          tx,
          orig.billId,
          orig.settlementVoucherId,
          orig.settlementLineNo,
        );
        await this.assertVisible(tx, scope, [
          bill.voucherId,
          orig.settlementVoucherId,
        ]);
        const [already] = await tx
          .select({ id: acBillAllocation.id })
          .from(acBillAllocation)
          .where(eq(acBillAllocation.reversalOfId, id));
        if (already)
          throw new ConflictException(
            'This allocation has already been reversed',
          );
        const today = await this.clock.today(tenant);
        const [row] = await tx
          .insert(acBillAllocation)
          .values({
            billId: bill.id,
            settlementVoucherId: orig.settlementVoucherId,
            settlementLineNo: orig.settlementLineNo,
            amountMinor: orig.amountMinor,
            currency: orig.currency,
            allocatedOn: today > orig.allocatedOn ? today : orig.allocatedOn,
            batchKey: dto.idempotencyKey,
            requestHash: hash,
            reversalOfId: orig.id,
            createdBy: tenant.userId,
          })
          .returning();
        await this.publish(tx, tenant, [row], 'deallocated');
        return { rows: [row], replayed: false, remainder: undefined };
      }),
    );
    await this.after(tenant, result, 'deallocated');
    return { allocation: toApi(result.rows[0]), replayed: result.replayed };
  }

  /** Receipts and payments on party ledgers, with how much of each is still unapplied. */
  async settlements(tenant: TenantContext, q: SettlementsQueryDto) {
    const scope = await this.access.scope(tenant);
    const limit = q.limit ?? 50;
    const offset = q.offset ?? 0;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const reversal = sql`EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acVoucher.id})`;
      const asReceivable = and(
        eq(acParty.receivableLedgerId, acVoucherLine.ledgerId),
        gt(acVoucherLine.creditMinor, 0n),
      );
      const asPayable = and(
        eq(acParty.payableLedgerId, acVoucherLine.ledgerId),
        gt(acVoucherLine.debitMinor, 0n),
      );
      const amount = sql`CASE WHEN ${acParty.receivableLedgerId} = ${acVoucherLine.ledgerId} THEN ${acVoucherLine.creditMinor} ELSE ${acVoucherLine.debitMinor} END`;
      const applied = sql`ac_net_allocated_from_line(${acVoucherLine.voucherId}, ${acVoucherLine.lineNo})`;
      const where: SQL[] = [
        sql`${acVoucher.reversalOfId} IS NULL`,
        sql`NOT ${reversal}`,
      ];
      if (q.partyId) where.push(eq(acParty.id, q.partyId));
      if (q.advances === 'true')
        where.push(
          sql`EXISTS (SELECT 1 FROM ac_voucher_types t WHERE t.id = ${acVoucher.voucherTypeId} AND t.kind IN ('payment', 'receipt'))`,
        );
      const inBranch = branchCondition(acVoucher.branchId, q.branchId, scope);
      if (inBranch) where.push(inBranch);
      if (q.direction === 'receivable')
        where.push(
          sql`${acParty.receivableLedgerId} = ${acVoucherLine.ledgerId}`,
        );
      if (q.direction === 'payable')
        where.push(sql`${acParty.payableLedgerId} = ${acVoucherLine.ledgerId}`);
      const show = q.show ?? (q.all === 'true' ? 'all' : 'unapplied');
      if (show === 'unapplied') where.push(sql`${amount} - ${applied} > 0`);
      if (show === 'applied') where.push(sql`${applied} > 0`);
      const cond = and(...where);
      const base = () =>
        db
          .select({
            voucherId: acVoucherLine.voucherId,
            lineNo: acVoucherLine.lineNo,
            number: acVoucher.number,
            voucherKind: acVoucherType.kind,
            voucherDate: acVoucher.voucherDate,
            partyId: acParty.id,
            partyCode: acParty.code,
            partyName: acParty.name,
            direction: sql<string>`CASE WHEN ${acParty.receivableLedgerId} = ${acVoucherLine.ledgerId} THEN 'receivable' ELSE 'payable' END`,
            branchId: acVoucher.branchId,
            currency: acVoucherLine.currency,
            amount: sql<string>`${amount}::text`,
            applied: sql<string>`${applied}::text`,
          })
          .from(acVoucherLine)
          .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
          .innerJoin(acParty, or(asReceivable, asPayable))
          .innerJoin(
            acVoucherType,
            eq(acVoucherType.id, acVoucher.voucherTypeId),
          );
      const rows = await base()
        .where(cond)
        .orderBy(
          asc(acVoucher.voucherDate),
          asc(acVoucher.id),
          asc(acVoucherLine.lineNo),
        )
        .limit(limit)
        .offset(offset);
      const [agg] = await db
        .select({ total: count() })
        .from(acVoucherLine)
        .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
        .innerJoin(acParty, or(asReceivable, asPayable))
        .where(cond);
      return {
        rows: rows.map((r) => ({
          ...r,
          amountMinor: r.amount,
          appliedMinor: r.applied,
          unappliedMinor: (BigInt(r.amount) - BigInt(r.applied)).toString(),
        })),
        total: Number(agg.total),
        limit,
        offset,
      };
    });
  }

  // ---- internals --------------------------------------------------------------------------------------

  private lockKey(tx: NodePgDatabase, key: string) {
    return tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':ac-alloc:' || ${key}))`,
    );
  }

  /** The rows a request already wrote under this key, or null; the same key with another request is 409. */
  private async replay(tx: NodePgDatabase, key: string, hash: string) {
    const rows = await tx
      .select()
      .from(acBillAllocation)
      .where(eq(acBillAllocation.batchKey, key))
      .orderBy(asc(acBillAllocation.createdAt), asc(acBillAllocation.id));
    if (rows.length === 0) return null;
    if (rows[0].requestHash !== hash) {
      throw new ConflictException(
        'This idempotency key was already used for a different request',
      );
    }
    return rows;
  }

  /** Locks the bill, then the settlement line: the same order as the database trigger. */
  /** The vouchers among `ids` a user limited to some branches may see; everything for an unrestricted user. */
  private async visibleVouchers(
    db: NodePgDatabase,
    scope: BranchScope,
    ids: string[],
  ): Promise<Set<string>> {
    if (scope === null || ids.length === 0) return new Set(ids);
    const rows = await db
      .select({ id: acVoucher.id, branchId: acVoucher.branchId })
      .from(acVoucher)
      .where(inArray(acVoucher.id, ids));
    return new Set(
      rows.filter((r) => inScope(scope, r.branchId)).map((r) => r.id),
    );
  }

  /** A restricted user cannot act on a bill or a settlement outside their branches; it reads as not found. */
  private async assertVisible(
    db: NodePgDatabase,
    scope: BranchScope,
    ids: string[],
  ) {
    const visible = await this.visibleVouchers(db, scope, ids);
    if (ids.some((id) => !visible.has(id)))
      throw new NotFoundException('Voucher not found');
  }

  private async lockPair(
    tx: NodePgDatabase,
    billId: string,
    voucherId: string,
    lineNo: number,
  ) {
    const [bill] = await tx
      .select()
      .from(acBill)
      .where(eq(acBill.id, billId))
      .for('update');
    if (!bill) throw new NotFoundException('Bill not found');
    const [line] = await tx
      .select()
      .from(acVoucherLine)
      .where(
        and(
          eq(acVoucherLine.voucherId, voucherId),
          eq(acVoucherLine.lineNo, lineNo),
        ),
      )
      .for('update');
    if (!line) throw new NotFoundException('Settlement line not found');
    return { bill, line };
  }

  /** Checks the line can settle this bill and returns its amount and date. Friendly errors; the trigger backstops. */
  private async settlementFor(
    tx: NodePgDatabase,
    bill: {
      partyId: string;
      direction: string;
      currency: string;
      voucherId?: string;
    },
    line: typeof acVoucherLine.$inferSelect,
    voucherId: string,
  ) {
    const [party] = await tx
      .select()
      .from(acParty)
      .where(eq(acParty.id, bill.partyId));
    const expected =
      bill.direction === 'receivable'
        ? party?.receivableLedgerId
        : party?.payableLedgerId;
    const amount =
      bill.direction === 'receivable' ? line.creditMinor : line.debitMinor;
    if (!expected || line.ledgerId !== expected || amount <= 0n) {
      throw new BadRequestException(
        `The settlement line must be on the same party's ${bill.direction} ledger, on the settling side`,
      );
    }
    if (line.currency !== bill.currency) {
      throw new BadRequestException(
        'The settlement and the bill must be in the same currency',
      );
    }
    const [voucher] = await tx
      .select()
      .from(acVoucher)
      .where(eq(acVoucher.id, voucherId));
    if (voucher.reversalOfId) {
      throw new ConflictException(
        'A reversal voucher cannot be used as a settlement',
      );
    }
    const reversed = await this.reversedVoucherIds(
      tx,
      bill.voucherId ? [voucherId, bill.voucherId] : [voucherId],
    );
    if (reversed.size > 0) {
      throw new ConflictException(
        'A reversed bill or settlement cannot be allocated',
      );
    }
    return { amount, voucherDate: voucher.voucherDate };
  }

  private async reversedVoucherIds(tx: NodePgDatabase, ids: string[]) {
    if (ids.length === 0) return new Set<string>();
    const rows = await tx
      .select({ of: acVoucher.reversalOfId })
      .from(acVoucher)
      .where(inArray(acVoucher.reversalOfId, ids));
    return new Set(rows.map((r) => r.of as string));
  }

  private async netToBill(tx: NodePgDatabase, billId: string): Promise<bigint> {
    const r = await tx.execute(
      sql`SELECT ac_net_allocated_to_bill(${billId}::uuid)::text AS v`,
    );
    return BigInt((r.rows[0] as { v: string }).v);
  }

  private async netFromLine(
    tx: NodePgDatabase,
    voucherId: string,
    lineNo: number,
  ): Promise<bigint> {
    const r = await tx.execute(
      sql`SELECT ac_net_allocated_from_line(${voucherId}::uuid, ${lineNo}::smallint)::text AS v`,
    );
    return BigInt((r.rows[0] as { v: string }).v);
  }

  private async sameBooks(tx: NodePgDatabase, voucherIds: string[]) {
    const rows = await tx
      .select({ id: acVoucher.id, branchId: acVoucher.branchId })
      .from(acVoucher)
      .where(inArray(acVoucher.id, voucherIds));
    return this.companies.sameCompany(
      tx,
      rows.map((r) => r.branchId),
    );
  }

  private async insert(
    tx: NodePgDatabase,
    tenant: TenantContext,
    key: string,
    hash: string,
    items: Array<{
      bill: Bill;
      voucherId: string;
      lineNo: number;
      voucherDate: string;
      amount: bigint;
    }>,
  ) {
    for (const i of items)
      if (!(await this.sameBooks(tx, [i.bill.voucherId, i.voucherId])))
        throw new ConflictException(
          'The bill and the payment belong to different companies',
        );
    const rows = await tx
      .insert(acBillAllocation)
      .values(
        items.map((i) => ({
          billId: i.bill.id,
          settlementVoucherId: i.voucherId,
          settlementLineNo: i.lineNo,
          amountMinor: i.amount,
          currency: i.bill.currency,
          allocatedOn: allocationDate(i.bill.billDate, i.voucherDate),
          batchKey: key,
          requestHash: hash,
          createdBy: tenant.userId,
        })),
      )
      .returning();
    await this.publish(tx, tenant, rows, 'allocated');
    return rows;
  }

  /** The outbox events commit with the allocation rows (ids only, never amounts). */
  private async publish(
    tx: NodePgDatabase,
    tenant: TenantContext,
    rows: Allocation[],
    verb: 'allocated' | 'deallocated',
  ) {
    for (const a of rows) {
      await this.events.publish(tx, {
        type: `accounting.bill.${verb}`,
        payload: {
          allocationId: a.id,
          billId: a.billId,
          settlementVoucherId: a.settlementVoucherId,
        },
        actorId: tenant.userId,
      });
    }
  }

  /** The audit store is another database, so it is written after the commit; ids only. */
  private async after(
    tenant: TenantContext,
    result: { rows: Allocation[]; replayed: boolean },
    verb: 'allocated' | 'deallocated',
  ) {
    if (result.replayed || result.rows.length === 0) return;
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: `accounting.bill.${verb}`,
      metadata: { allocationIds: result.rows.map((a) => a.id) },
    });
  }
}
