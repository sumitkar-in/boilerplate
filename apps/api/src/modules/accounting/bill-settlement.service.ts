import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { and, asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AllocationsService } from './allocations.service';
import { cashLedgers } from './cash-ledgers';
import { DraftApprovalService } from './draft-approval.service';
import type { SettleBillDto } from './dto/bill-settle.dto';
import { acBillAllocation } from './entities/allocation';
import { acBill } from './entities/bill';
import { acFxDocument } from './entities/fx';
import { acParty } from './entities/party';
import { acVoucher } from './entities/voucher';
import { acVoucherType } from './entities/voucher-type';
import { assertNotBackdated } from './backdating-check';
import { PostingService, type PostResult } from './posting.service';

/**
 * Takes a receipt, or records a payment, straight from a bill: the voucher and its allocation are one
 * transaction, under a lock on the bill, so it can never be settled for more than it owes.
 */
@Injectable()
export class BillSettlementService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly posting: PostingService,
    private readonly allocations: AllocationsService,
    private readonly access: BranchAccessService,
    private readonly approval: DraftApprovalService,
  ) {}

  async settle(tenant: TenantContext, billId: string, dto: SettleBillDto) {
    const found = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select({ bill: acBill, branchId: acVoucher.branchId })
        .from(acBill)
        .innerJoin(acVoucher, eq(acVoucher.id, acBill.voucherId))
        .where(eq(acBill.id, billId));
      if (!row) throw new NotFoundException('Bill not found');
      const receipt = row.bill.direction === 'receivable';
      const [type] = await db
        .select({ id: acVoucherType.id })
        .from(acVoucherType)
        .where(
          and(
            eq(acVoucherType.kind, receipt ? 'receipt' : 'payment'),
            eq(acVoucherType.isActive, true),
          ),
        )
        .orderBy(asc(acVoucherType.code))
        .limit(1);
      if (!type)
        throw new ConflictException('Install the default voucher types first');
      return { ...row, receipt, typeId: type.id };
    });
    const branchId = found.branchId ?? undefined;
    await this.access.assertCanPost(tenant, branchId);
    // The same rule as a voucher typed by hand: no way round approval from here.
    await this.approval.assertDirectPost(tenant, found.typeId);
    let posted: PostResult | undefined;
    const settled = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [bill] = await tx
          .select()
          .from(acBill)
          .where(eq(acBill.id, billId))
          .for('update');
        const prior = await this.replay(tx, billId, dto);
        if (prior) return { ...prior, replayed: true };
        await assertNotBackdated(tx, dto.date);
        const amount = BigInt(dto.amountMinor);
        await this.assertSettleable(tx, bill, dto, amount);
        const [party] = await tx
          .select()
          .from(acParty)
          .where(eq(acParty.id, bill.partyId));
        const partyLedgerId = found.receipt
          ? party.receivableLedgerId
          : party.payableLedgerId;
        if (!partyLedgerId)
          throw new ConflictException('The party has no ledger to settle');
        const money = {
          ledgerId: dto.moneyLedgerId,
          side: found.receipt ? ('debit' as const) : ('credit' as const),
          minor: amount,
        };
        const owed = {
          ledgerId: partyLedgerId,
          side: found.receipt ? ('credit' as const) : ('debit' as const),
          minor: amount,
        };
        const result = await this.posting.postWithin(tx, {
          voucherTypeId: found.typeId,
          voucherDate: dto.date,
          currency: bill.currency,
          narration: `${found.receipt ? 'Receipt' : 'Payment'} for ${bill.billNo}`,
          reference: dto.reference,
          branchId,
          idempotencyKey: dto.idempotencyKey,
          lines: found.receipt ? [money, owed] : [owed, money],
          actorId: tenant.userId,
        });
        posted = result;
        const line = result.lines.find((l) => l.ledgerId === partyLedgerId)!;
        await this.allocations.allocateWithin(
          tx,
          tenant,
          `settle:${result.voucher.id}`,
          createHash('sha256')
            .update(`settle|${billId}|${amount}`)
            .digest('hex'),
          {
            bill,
            voucherId: result.voucher.id,
            lineNo: line.lineNo,
            voucherDate: dto.date,
            amount,
          },
        );
        return {
          voucherId: result.voucher.id,
          number: result.voucher.number,
          replayed: false,
        };
      }),
    );
    if (posted) await this.posting.auditPosted(tenant, posted);
    return settled;
  }

  private async assertSettleable(
    tx: NodePgDatabase,
    bill: typeof acBill.$inferSelect,
    dto: SettleBillDto,
    amount: bigint,
  ) {
    const [foreign] = await tx
      .select({ id: acFxDocument.voucherId })
      .from(acFxDocument)
      .where(eq(acFxDocument.voucherId, bill.voucherId));
    if (foreign)
      throw new ConflictException(
        'This bill is in a foreign currency: settle it from the foreign currency page',
      );
    const [reversed] = await tx
      .select({ id: acVoucher.id })
      .from(acVoucher)
      .where(eq(acVoucher.reversalOfId, bill.voucherId));
    if (reversed) throw new ConflictException('This bill has been reversed');
    if (dto.date < bill.billDate)
      throw new BadRequestException(
        'The money cannot be dated before the bill',
      );
    if (!(await cashLedgers(tx)).some((l) => l.id === dto.moneyLedgerId))
      throw new BadRequestException('Choose a cash or bank ledger');
    const owed = (await this.allocations.outstandingOfBills(tx, [bill])).get(
      bill.id,
    )!;
    if (amount > owed)
      throw new ConflictException(
        'That is more than is still owed on this bill',
      );
  }

  private async replay(tx: NodePgDatabase, billId: string, dto: SettleBillDto) {
    const [voucher] = await tx
      .select({ id: acVoucher.id, number: acVoucher.number })
      .from(acVoucher)
      .where(eq(acVoucher.idempotencyKey, dto.idempotencyKey));
    if (!voucher) return null;
    const [allocation] = await tx
      .select({ amount: acBillAllocation.amountMinor })
      .from(acBillAllocation)
      .where(
        and(
          eq(acBillAllocation.settlementVoucherId, voucher.id),
          eq(acBillAllocation.billId, billId),
        ),
      );
    if (allocation?.amount !== BigInt(dto.amountMinor))
      throw new ConflictException(
        'This idempotency key was used for a different entry',
      );
    return { voucherId: voucher.id, number: voucher.number };
  }
}
