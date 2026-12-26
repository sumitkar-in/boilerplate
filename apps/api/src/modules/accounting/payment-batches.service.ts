import { minorToDecimal } from '@boilerplate/contracts';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { AuditLogService } from '../../core/common/audit-log.service';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import { toCsv } from '../../core/common/csv';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AllocationsService } from './allocations.service';
import { scopeCondition } from './branch-scope';
import { cashLedgers } from './cash-ledgers';
import type {
  ConfirmPaymentBatchDto,
  CreatePaymentBatchDto,
} from './dto/payment-batch.dto';
import { acBill } from './entities/bill';
import { acFxDocument } from './entities/fx';
import { acParty } from './entities/party';
import {
  acPaymentBatch,
  acPaymentBatchLine,
  type PaymentBatchStatus,
} from './entities/payment-batch';
import { acVoucher } from './entities/voucher';
import { acVoucherType } from './entities/voucher-type';
import { assertNotBackdated } from './backdating-check';
import { PostingService, type PostResult } from './posting.service';

type Batch = typeof acPaymentBatch.$inferSelect;
type Bill = typeof acBill.$inferSelect;

/** A batch in one of these still intends to pay its bills. */
const LIVE: PaymentBatchStatus[] = ['submitted', 'approved', 'exported'];

const toApi = <T extends Batch>(b: T) => ({
  ...b,
  totalMinor: b.totalMinor.toString(),
});

const LIST_CONFIG: ListQueryConfig = {
  fields: {
    plannedDate: acPaymentBatch.plannedDate,
    status: acPaymentBatch.status,
    totalMinor: acPaymentBatch.totalMinor,
    createdAt: acPaymentBatch.createdAt,
  },
  searchFields: [],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

/**
 * Supplier payments raised by one person, approved by another, sent to the bank as a file and posted only once
 * paid (ADR 0139). Nothing is edited after it is raised: cancel it and raise it again.
 */
@Injectable()
export class PaymentBatchesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly posting: PostingService,
    private readonly allocations: AllocationsService,
    private readonly audit: AuditLogService,
  ) {}

  async findAll(tenant: TenantContext, query: ListQueryDto = {}) {
    const limited = scopeCondition(
      acPaymentBatch.branchId,
      await this.access.scope(tenant),
    );
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(
        db,
        acPaymentBatch,
        query,
        LIST_CONFIG,
        limited ? [limited] : [],
      ),
    );
    return { ...page, rows: page.rows.map(toApi) };
  }

  findOne(tenant: TenantContext, id: string) {
    return this.locked(tenant, id, async (tx, batch) => ({
      ...toApi(batch),
      isMine: batch.createdBy === tenant.userId,
      lines: (await this.lines(tx, id)).map((l) => ({
        ...l,
        amountMinor: l.amountMinor.toString(),
      })),
    }));
  }

  async create(tenant: TenantContext, dto: CreatePaymentBatchDto) {
    const made = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        if (!(await cashLedgers(tx)).some((l) => l.id === dto.moneyLedgerId))
          throw new BadRequestException('Choose a cash or bank ledger');
        const wanted = dto.lines.map((l) => ({
          billId: l.billId,
          amountMinor: BigInt(l.amountMinor),
        }));
        const bills = await this.lockBills(
          tx,
          wanted.map((l) => l.billId),
        );
        const { branchId, currency } = await this.shared(tx, bills);
        await this.access.assertCanPost(tenant, branchId ?? undefined);
        await this.assertOwed(tx, bills, wanted, true);
        const [batch] = await tx
          .insert(acPaymentBatch)
          .values({
            plannedDate: dto.plannedDate,
            moneyLedgerId: dto.moneyLedgerId,
            currency,
            branchId,
            totalMinor: wanted.reduce((s, l) => s + l.amountMinor, 0n),
            createdBy: tenant.userId,
          })
          .returning();
        await tx.insert(acPaymentBatchLine).values(
          wanted.map((l) => ({
            ...l,
            batchId: batch.id,
            currency: batch.currency,
          })),
        );
        return batch;
      }),
    );
    await this.record(tenant, 'created', made.id);
    return toApi(made);
  }

  /** Never the person who raised it, owners included. */
  async approve(tenant: TenantContext, id: string) {
    const done = await this.locked(tenant, id, async (tx, batch) => {
      this.assertStatus(batch, ['submitted']);
      if (batch.createdBy === tenant.userId)
        throw new ForbiddenException(
          'A second person has to approve a payment batch',
        );
      const lines = await this.lines(tx, id);
      const bills = await this.lockBills(
        tx,
        lines.map((l) => l.billId),
      );
      await this.assertOwed(tx, bills, lines, false);
      return this.move(tx, id, {
        status: 'approved',
        approvedBy: tenant.userId,
      });
    });
    await this.record(tenant, 'approved', id);
    return done;
  }

  async cancel(tenant: TenantContext, id: string) {
    const done = await this.locked(tenant, id, async (tx, batch) => {
      // Once the file is out the bank may pay it: confirm it, failing the lines that were not paid.
      this.assertStatus(batch, ['submitted', 'approved']);
      return this.move(tx, id, { status: 'cancelled' });
    });
    await this.record(tenant, 'cancelled', id);
    return done;
  }

  /** Beneficiaries are named by party code; no account numbers leave the books (ADR 0096). */
  async bankFile(tenant: TenantContext, id: string) {
    const file = await this.locked(tenant, id, async (tx, batch) => {
      this.assertStatus(batch, ['approved', 'exported']);
      const lines = await this.lines(tx, id);
      await this.move(tx, id, { status: 'exported' });
      return {
        fileName: `payments-${batch.plannedDate}-${id.slice(0, 8)}.csv`,
        content: toCsv([
          [
            'beneficiary_code',
            'beneficiary_name',
            'amount',
            'currency',
            'reference',
            'value_date',
          ],
          ...lines.map((l) => [
            l.partyCode,
            l.partyName,
            minorToDecimal(l.amountMinor.toString(), batch.currency),
            batch.currency,
            l.billNo,
            batch.plannedDate,
          ]),
        ]),
      };
    });
    await this.record(tenant, 'exported', id);
    return file;
  }

  /** Posts one payment per line the bank paid, and sets it against its bill. All or nothing. */
  async confirm(
    tenant: TenantContext,
    id: string,
    dto: ConfirmPaymentBatchDto,
  ) {
    const posted: PostResult[] = [];
    const done = await this.locked(tenant, id, async (tx, batch) => {
      this.assertStatus(batch, ['approved', 'exported']);
      await this.access.assertCanPost(tenant, batch.branchId ?? undefined);
      const lines = await this.lines(tx, id);
      const failed = new Set(dto.failedLineIds ?? []);
      if ([...failed].some((f) => !lines.some((l) => l.id === f)))
        throw new BadRequestException('A failed line is not in this batch');
      const paid = lines.filter((l) => !failed.has(l.id));
      const bills = await this.lockBills(
        tx,
        paid.map((l) => l.billId),
      );
      await assertNotBackdated(tx, dto.paidOn);
      await this.assertOwed(tx, bills, paid, false);
      const [type] = await tx
        .select({ id: acVoucherType.id })
        .from(acVoucherType)
        .where(
          and(
            eq(acVoucherType.kind, 'payment'),
            eq(acVoucherType.isActive, true),
          ),
        )
        .orderBy(asc(acVoucherType.code))
        .limit(1);
      if (!type)
        throw new ConflictException('Install the default voucher types first');
      for (const line of paid)
        posted.push(
          await this.pay(tenant, tx, {
            batch,
            line,
            bill: bills.find((b) => b.id === line.billId)!,
            typeId: type.id,
            date: dto.paidOn,
          }),
        );
      if (failed.size)
        await tx
          .update(acPaymentBatchLine)
          .set({ status: 'failed' })
          .where(inArray(acPaymentBatchLine.id, [...failed]));
      return this.move(tx, id, { status: 'paid', paidOn: dto.paidOn });
    });
    for (const result of posted) await this.posting.auditPosted(tenant, result);
    await this.record(tenant, 'paid', id);
    return done;
  }

  private async pay(
    tenant: TenantContext,
    tx: NodePgDatabase,
    p: {
      batch: Batch;
      line: { id: string; amountMinor: bigint };
      bill: Bill;
      typeId: string;
      date: string;
    },
  ) {
    if (p.date < p.bill.billDate)
      throw new BadRequestException('A payment cannot be dated before a bill');
    const [party] = await tx
      .select()
      .from(acParty)
      .where(eq(acParty.id, p.bill.partyId));
    if (!party.payableLedgerId)
      throw new ConflictException('A supplier has no ledger to pay');
    const amount = p.line.amountMinor;
    const result = await this.posting.postWithin(tx, {
      voucherTypeId: p.typeId,
      voucherDate: p.date,
      currency: p.batch.currency,
      narration: `Payment for ${p.bill.billNo}`,
      branchId: p.batch.branchId ?? undefined,
      idempotencyKey: `payment-batch:${p.line.id}`,
      lines: [
        { ledgerId: party.payableLedgerId, side: 'debit', minor: amount },
        { ledgerId: p.batch.moneyLedgerId, side: 'credit', minor: amount },
      ],
      actorId: tenant.userId,
    });
    await this.allocations.allocateWithin(
      tx,
      tenant,
      `payment-batch:${p.line.id}`,
      createHash('sha256').update(`batch|${p.bill.id}|${amount}`).digest('hex'),
      {
        bill: p.bill,
        voucherId: result.voucher.id,
        lineNo: 1,
        voucherDate: p.date,
        amount,
      },
    );
    await tx
      .update(acPaymentBatchLine)
      .set({ status: 'paid', voucherId: result.voucher.id })
      .where(eq(acPaymentBatchLine.id, p.line.id));
    return result;
  }

  /** Locked in id order, so two batches over the same bills cannot deadlock. */
  private async lockBills(tx: NodePgDatabase, ids: string[]) {
    if (!ids.length) return [];
    const bills = await tx
      .select()
      .from(acBill)
      .where(inArray(acBill.id, ids))
      .orderBy(asc(acBill.id))
      .for('update');
    if (bills.length !== ids.length)
      throw new BadRequestException('A bill was not found');
    return bills;
  }

  /** One batch is one branch and one currency, of suppliers' bills in the books' own currency. */
  private async shared(tx: NodePgDatabase, bills: Bill[]) {
    if (bills.some((b) => b.direction !== 'payable'))
      throw new BadRequestException(
        "Only suppliers' bills are paid in a batch",
      );
    const voucherIds = bills.map((b) => b.voucherId);
    const [foreign] = await tx
      .select({ id: acFxDocument.voucherId })
      .from(acFxDocument)
      .where(inArray(acFxDocument.voucherId, voucherIds))
      .limit(1);
    if (foreign)
      throw new ConflictException(
        'Foreign currency bills are not paid in a batch',
      );
    const branches = await tx
      .selectDistinct({ branchId: acVoucher.branchId })
      .from(acVoucher)
      .where(inArray(acVoucher.id, voucherIds));
    const currencies = new Set(bills.map((b) => b.currency));
    if (branches.length > 1 || currencies.size > 1)
      throw new BadRequestException(
        'Raise a separate batch for each branch and currency',
      );
    return { branchId: branches[0].branchId, currency: bills[0].currency };
  }

  /** `holding` also counts what other live batches already mean to pay. */
  private async assertOwed(
    tx: NodePgDatabase,
    bills: Bill[],
    lines: Array<{ billId: string; amountMinor: bigint }>,
    holding: boolean,
  ) {
    if (!lines.length) return;
    const voucherIds = bills.map((b) => b.voucherId);
    const [reversed] = await tx
      .select({ id: acVoucher.id })
      .from(acVoucher)
      .where(inArray(acVoucher.reversalOfId, voucherIds))
      .limit(1);
    if (reversed)
      throw new ConflictException('A bill in this batch has been reversed');
    const owed = await this.allocations.outstandingOfBills(tx, bills);
    const held = new Map<string, bigint>();
    if (holding) {
      const rows = await tx
        .select({
          billId: acPaymentBatchLine.billId,
          total: sql<string>`sum(${acPaymentBatchLine.amountMinor})`,
        })
        .from(acPaymentBatchLine)
        .innerJoin(
          acPaymentBatch,
          eq(acPaymentBatch.id, acPaymentBatchLine.batchId),
        )
        .where(
          and(
            inArray(acPaymentBatch.status, LIVE),
            inArray(
              acPaymentBatchLine.billId,
              lines.map((l) => l.billId),
            ),
          ),
        )
        .groupBy(acPaymentBatchLine.billId);
      for (const r of rows) held.set(r.billId, BigInt(r.total));
    }
    for (const line of lines) {
      const bill = bills.find((b) => b.id === line.billId)!;
      if (line.amountMinor + (held.get(bill.id) ?? 0n) > owed.get(bill.id)!)
        throw new ConflictException(
          `Bill ${bill.billNo} is not owed that much, counting batches already raised`,
        );
    }
  }

  private lines(tx: NodePgDatabase, batchId: string) {
    return tx
      .select({
        id: acPaymentBatchLine.id,
        billId: acPaymentBatchLine.billId,
        amountMinor: acPaymentBatchLine.amountMinor,
        status: acPaymentBatchLine.status,
        voucherId: acPaymentBatchLine.voucherId,
        billNo: acBill.billNo,
        partyCode: acParty.code,
        partyName: acParty.name,
      })
      .from(acPaymentBatchLine)
      .innerJoin(acBill, eq(acBill.id, acPaymentBatchLine.billId))
      .innerJoin(acParty, eq(acParty.id, acBill.partyId))
      .where(eq(acPaymentBatchLine.batchId, batchId))
      .orderBy(asc(acParty.name), asc(acBill.billNo));
  }

  private async locked<T>(
    tenant: TenantContext,
    id: string,
    work: (tx: NodePgDatabase, batch: Batch) => Promise<T>,
  ) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [batch] = await tx
          .select()
          .from(acPaymentBatch)
          .where(
            and(
              eq(acPaymentBatch.id, id),
              scopeCondition(acPaymentBatch.branchId, scope),
            ),
          )
          .for('update');
        return work(tx, assertFound(batch, 'Payment batch'));
      }),
    );
  }

  private async move(
    tx: NodePgDatabase,
    id: string,
    values: Partial<typeof acPaymentBatch.$inferInsert>,
  ) {
    const [row] = await tx
      .update(acPaymentBatch)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(acPaymentBatch.id, id))
      .returning();
    return toApi(row);
  }

  private assertStatus(batch: Batch, allowed: PaymentBatchStatus[]) {
    if (!allowed.includes(batch.status))
      throw new ConflictException(`This batch is already ${batch.status}`);
  }

  private record(tenant: TenantContext, action: string, id: string) {
    return this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: `accounting.payment-batch.${action}`,
      metadata: { paymentBatchId: id },
    });
  }
}
