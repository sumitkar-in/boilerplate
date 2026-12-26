import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AllocationsService } from './allocations.service';
import { assertNotBackdated } from './backdating-check';
import { cashLedgers } from './cash-ledgers';
import { DraftApprovalService } from './draft-approval.service';
import type { RefundAdvanceDto } from './dto/advance-refund.dto';
import { acBillAllocation } from './entities/allocation';
import { acBill } from './entities/bill';
import { acFxSettlement } from './entities/fx';
import { acParty } from './entities/party';
import { acVoucher, acVoucherLine } from './entities/voucher';
import { acVoucherType } from './entities/voucher-type';
import { acWithholdingEntry } from './entities/withholding';
import { PostingService, type PostResult } from './posting.service';

/**
 * Gives back an advance. The refund voucher raises a bill on the party's side and the advance is allocated
 * to it in the same transaction, so the advance closes instead of staying open beside the refund.
 */
@Injectable()
export class AdvanceRefundService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly posting: PostingService,
    private readonly allocations: AllocationsService,
    private readonly access: BranchAccessService,
    private readonly approval: DraftApprovalService,
  ) {}

  async refund(tenant: TenantContext, dto: RefundAdvanceDto) {
    const found = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.find(db, dto),
    );
    const branchId = found.branchId ?? undefined;
    await this.access.assertCanPost(tenant, branchId);
    await this.approval.assertDirectPost(tenant, found.typeId);
    const amount = BigInt(dto.amountMinor);
    let posted: PostResult | undefined;
    const done = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await assertNotBackdated(tx, dto.date);
        if (dto.date < found.date)
          throw new BadRequestException(
            'The refund cannot be dated before the advance',
          );
        if (!(await cashLedgers(tx)).some((l) => l.id === dto.moneyLedgerId))
          throw new BadRequestException('Choose a cash or bank ledger');
        // Money comes back in for an advance we paid, and goes out for one we received.
        const money = {
          ledgerId: dto.moneyLedgerId,
          side: found.received ? ('credit' as const) : ('debit' as const),
          minor: amount,
        };
        const billNo = `RF-${found.number}-${dto.idempotencyKey.slice(-8)}`;
        const party = {
          ledgerId: found.ledgerId,
          side: found.received ? ('debit' as const) : ('credit' as const),
          minor: amount,
          bill: { billNo, dueDate: dto.date },
        };
        const result = await this.posting.postWithin(tx, {
          voucherTypeId: found.typeId,
          voucherDate: dto.date,
          currency: found.currency,
          narration: `Refund of advance ${found.number}`,
          reference: dto.reference,
          branchId,
          idempotencyKey: dto.idempotencyKey,
          lines: [money, party],
          actorId: tenant.userId,
        });
        const [bill] = await tx
          .select()
          .from(acBill)
          .where(eq(acBill.voucherId, result.voucher.id));
        const answer = {
          voucherId: result.voucher.id,
          number: result.voucher.number,
        };
        if (result.replayed) {
          await this.assertSameAdvance(tx, bill.id, dto);
          return { ...answer, replayed: true };
        }
        posted = result;
        const [{ open }] = (
          await tx.execute<{ open: string }>(
            sql`SELECT (debit_minor + credit_minor - ac_net_allocated_from_line(voucher_id, line_no))::text AS open
                FROM ac_voucher_lines WHERE voucher_id = ${dto.voucherId}::uuid AND line_no = ${dto.lineNo} FOR UPDATE`,
          )
        ).rows;
        if (amount > BigInt(open))
          throw new ConflictException(
            'That is more than is left of this advance',
          );
        await this.allocations.allocateWithin(
          tx,
          tenant,
          `refund:${result.voucher.id}`,
          createHash('sha256')
            .update(`refund|${dto.voucherId}|${dto.lineNo}|${amount}`)
            .digest('hex'),
          {
            bill,
            voucherId: dto.voucherId,
            lineNo: dto.lineNo,
            voucherDate: found.date,
            amount,
          },
        );
        return { ...answer, replayed: false };
      }),
    );
    if (posted) await this.posting.auditPosted(tenant, posted);
    return done;
  }

  private async find(db: NodePgDatabase, dto: RefundAdvanceDto) {
    const [row] = await db
      .select({
        line: acVoucherLine,
        number: acVoucher.number,
        date: acVoucher.voucherDate,
        branchId: acVoucher.branchId,
        kind: acVoucherType.kind,
      })
      .from(acVoucherLine)
      .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
      .innerJoin(acVoucherType, eq(acVoucherType.id, acVoucher.voucherTypeId))
      .where(
        and(
          eq(acVoucherLine.voucherId, dto.voucherId),
          eq(acVoucherLine.lineNo, dto.lineNo),
        ),
      );
    if (!row || (row.kind !== 'payment' && row.kind !== 'receipt'))
      throw new NotFoundException('Advance not found');
    const [asReceivable] = await db
      .select({ id: acParty.id })
      .from(acParty)
      .where(eq(acParty.receivableLedgerId, row.line.ledgerId));
    const [asPayable] = await db
      .select({ id: acParty.id })
      .from(acParty)
      .where(eq(acParty.payableLedgerId, row.line.ledgerId));
    const received = !!asReceivable && row.line.creditMinor > 0n;
    if (!received && !(asPayable && row.line.debitMinor > 0n))
      throw new NotFoundException('Advance not found');
    const [foreign] = await db
      .select({ id: acFxSettlement.voucherId })
      .from(acFxSettlement)
      .where(eq(acFxSettlement.voucherId, dto.voucherId));
    if (foreign)
      throw new ConflictException(
        'This is a foreign currency payment: reverse its voucher instead',
      );
    const [deducted] = await db
      .select({ amount: acWithholdingEntry.amountMinor })
      .from(acWithholdingEntry)
      .where(eq(acWithholdingEntry.voucherId, dto.voucherId));
    if (deducted)
      throw new ConflictException(
        'Tax was recorded on this advance: reverse its voucher instead',
      );
    const [type] = await db
      .select({ id: acVoucherType.id })
      .from(acVoucherType)
      .where(
        and(
          eq(acVoucherType.kind, received ? 'payment' : 'receipt'),
          eq(acVoucherType.isActive, true),
        ),
      )
      .orderBy(asc(acVoucherType.code))
      .limit(1);
    if (!type)
      throw new ConflictException('Install the default voucher types first');
    return {
      received,
      ledgerId: row.line.ledgerId,
      currency: row.line.currency,
      number: row.number,
      date: row.date,
      branchId: row.branchId,
      typeId: type.id,
    };
  }

  private async assertSameAdvance(
    tx: NodePgDatabase,
    billId: string,
    dto: RefundAdvanceDto,
  ) {
    const [allocation] = await tx
      .select()
      .from(acBillAllocation)
      .where(eq(acBillAllocation.billId, billId));
    if (allocation?.settlementVoucherId !== dto.voucherId)
      throw new ConflictException(
        'This idempotency key was used for a different entry',
      );
  }
}
