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
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AllocationsService } from './allocations.service';
import { acBill } from './entities/bill';
import { acFxDocument } from './entities/fx';
import { acLedger } from './entities/ledger';
import { acParty } from './entities/party';
import { acSettings, acVoucher } from './entities/voucher';
import { acVoucherType } from './entities/voucher-type';
import { PostingService } from './posting.service';

export type WriteOffInput = {
  billId: string;
  date: string;
  amountMinor: string;
  expenseLedgerId: string;
  narration?: string;
  idempotencyKey: string;
  source?: { type: string; id: string };
};

/**
 * Writes off what a customer will not pay: a journal to the bad debt ledger, set against the bill. Output tax
 * is left as it was; reclaiming it is a matter for the tax adviser.
 */
@Injectable()
export class WriteOffsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly posting: PostingService,
    private readonly allocations: AllocationsService,
  ) {}

  /** The ledger named, else the one in the settings. */
  async ledgerFor(tenant: TenantContext, given?: string): Promise<string> {
    if (given) return given;
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select({ id: acSettings.badDebtLedgerId }).from(acSettings),
    );
    if (row?.id) return row.id;
    throw new BadRequestException(
      'Choose a bad debt ledger, or set one in Accounting settings',
    );
  }

  async postWithin(
    tenant: TenantContext,
    tx: NodePgDatabase,
    input: WriteOffInput,
  ) {
    const [bill] = await tx
      .select()
      .from(acBill)
      .where(eq(acBill.id, input.billId))
      .for('update');
    if (!bill) throw new NotFoundException('Bill not found');
    const amount = BigInt(input.amountMinor);
    await this.assertOpen(tx, bill, input, amount);
    const [party] = await tx
      .select()
      .from(acParty)
      .where(eq(acParty.id, bill.partyId));
    const [voucherOfBill] = await tx
      .select({ branchId: acVoucher.branchId })
      .from(acVoucher)
      .where(eq(acVoucher.id, bill.voucherId));
    const [type] = await tx
      .select({ id: acVoucherType.id })
      .from(acVoucherType)
      .where(
        and(
          eq(acVoucherType.kind, 'journal'),
          eq(acVoucherType.isActive, true),
        ),
      )
      .orderBy(asc(acVoucherType.code))
      .limit(1);
    if (!type || !party.receivableLedgerId)
      throw new ConflictException('Install the default voucher types first');
    const result = await this.posting.postWithin(tx, {
      voucherTypeId: type.id,
      voucherDate: input.date,
      currency: bill.currency,
      narration: input.narration ?? `Write-off of ${bill.billNo}`,
      branchId: voucherOfBill.branchId ?? undefined,
      idempotencyKey: input.idempotencyKey,
      lines: [
        { ledgerId: input.expenseLedgerId, side: 'debit', minor: amount },
        { ledgerId: party.receivableLedgerId, side: 'credit', minor: amount },
      ],
      actorId: tenant.userId,
      source: input.source,
    });
    await this.allocations.allocateWithin(
      tx,
      tenant,
      `write-off:${result.voucher.id}`,
      createHash('sha256')
        .update(`write-off|${bill.id}|${amount}`)
        .digest('hex'),
      {
        bill,
        voucherId: result.voucher.id,
        lineNo: 2,
        voucherDate: input.date,
        amount,
      },
    );
    return result;
  }

  private async assertOpen(
    tx: NodePgDatabase,
    bill: typeof acBill.$inferSelect,
    input: WriteOffInput,
    amount: bigint,
  ) {
    if (bill.direction !== 'receivable')
      throw new BadRequestException("Only a customer's bill is written off");
    const [ledger] = await tx
      .select({ nature: acLedger.nature })
      .from(acLedger)
      .where(eq(acLedger.id, input.expenseLedgerId));
    if (ledger?.nature !== 'expense')
      throw new BadRequestException('The bad debt ledger must be an expense');
    const [foreign] = await tx
      .select({ id: acFxDocument.voucherId })
      .from(acFxDocument)
      .where(eq(acFxDocument.voucherId, bill.voucherId));
    if (foreign)
      throw new ConflictException(
        'A foreign currency bill is not written off here',
      );
    const [reversed] = await tx
      .select({ id: acVoucher.id })
      .from(acVoucher)
      .where(eq(acVoucher.reversalOfId, bill.voucherId));
    if (reversed) throw new ConflictException('This bill has been reversed');
    if (input.date < bill.billDate)
      throw new BadRequestException(
        'A write-off cannot be dated before the bill',
      );
    const owed = (
      await this.allocations.outstandingOfVouchers(tx, [bill.voucherId])
    ).get(bill.voucherId)!;
    if (amount > owed)
      throw new ConflictException(
        'That is more than is still owed on this bill',
      );
  }
}
