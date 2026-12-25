import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingSettingsService } from '../accounting';
import { BillsService } from './bills.service';
import type { CreateBillDto } from './dto/retail.dto';
import type { ExchangeDto } from './dto/returns.dto';
import {
  EXCHANGE_KIND,
  retailBill,
  retailPaymentMode,
} from './entities/retail';
import { retailReturn } from './entities/retail';
import { hashOf } from './return-store';
import { SalesReturnsService } from './sales-returns.service';

const least = (...values: bigint[]) => values.reduce((a, b) => (b < a ? b : a));

/**
 * A return and a new bill in one transaction. What the returned goods are worth pays for the new ones
 * through a clearing account that always nets to nil; only the difference is money.
 */
@Injectable()
export class ExchangeService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly bills: BillsService,
    private readonly returns: SalesReturnsService,
    private readonly accounting: AccountingSettingsService,
  ) {}

  async create(tenant: TenantContext, billId: string, dto: ExchangeDto) {
    const hash = hashOf({ billId, ...dto, idempotencyKey: undefined });
    const keys = {
      bill: `${dto.idempotencyKey}:bill`,
      back: `${dto.idempotencyKey}:return`,
    };
    const done = await this.replay(tenant, keys, hash);
    if (done) return done;

    const source = await this.returns.source(tenant, billId);
    const worth = await this.returns.preview(tenant, billId, dto.lines);
    // The new bill is made where the old one was: same customer, branch and warehouse.
    const original = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select({
          partyId: retailBill.partyId,
          branchId: retailBill.branchId,
          warehouseId: retailBill.warehouseId,
        })
        .from(retailBill)
        .where(eq(retailBill.id, billId));
      return assertFound(row, 'Bill');
    });
    const draft: CreateBillDto = {
      ...dto.bill,
      partyId: original.partyId ?? undefined,
      branchId: original.branchId ?? undefined,
      warehouseId: dto.bill.warehouseId ?? original.warehouseId,
      billDate: dto.returnDate,
      idempotencyKey: keys.bill,
    };
    const prepared = await this.bills.prepare(tenant, draft);
    const applied = least(
      BigInt(worth.totalMinor),
      prepared.total,
      BigInt(source.refundableMinor ?? '0'),
    );
    const tax = await this.returns.taxLines(tenant, billId);

    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const modeId = applied > 0n ? await this.mode(tx) : undefined;
        const clearing = modeId
          ? [{ modeId, amountMinor: applied.toString() }]
          : [];
        const bill: CreateBillDto = {
          ...draft,
          payments: [...clearing, ...(dto.payments ?? [])],
        };
        this.bills.assertSettles(prepared.total, bill);
        const returned = await this.returns.createWithin(
          tenant,
          tx,
          billId,
          {
            returnDate: dto.returnDate,
            reason: dto.reason,
            lines: dto.lines,
            refunds: [...clearing, ...(dto.refunds ?? [])],
            idempotencyKey: keys.back,
          },
          { tax, hash },
          modeId,
        );
        const sold = await this.bills.createWithin(
          tenant,
          tx,
          bill,
          hash,
          prepared,
          modeId,
        );
        return {
          returnNumber: returned.number,
          billId: sold.id,
          billNumber: sold.number,
          appliedMinor: applied.toString(),
        };
      }),
    );
  }

  private replay(
    tenant: TenantContext,
    keys: { bill: string; back: string },
    hash: string,
  ) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [bill] = await db
        .select()
        .from(retailBill)
        .where(eq(retailBill.idempotencyKey, keys.bill));
      if (!bill) return null;
      if (bill.requestHash !== hash)
        throw new ConflictException(
          'This idempotency key was used for a different exchange',
        );
      const [back] = await db
        .select({ number: retailReturn.number })
        .from(retailReturn)
        .where(eq(retailReturn.idempotencyKey, keys.back));
      return {
        returnNumber: assertFound(back, 'Return').number,
        billId: bill.id,
        billNumber: bill.number,
        replayed: true,
      };
    });
  }

  private async mode(db: NodePgDatabase): Promise<string> {
    const ledgerId = await this.accounting.ensureLedger(db, {
      group: 'current-liabilities',
      code: 'EXCHANGE-CLEARING',
      name: 'Exchange clearing',
      nature: 'liability',
    });
    if (!ledgerId)
      throw new BadRequestException('Install the chart of accounts first');
    await db
      .insert(retailPaymentMode)
      .values({
        code: 'EXCHANGE',
        name: 'Exchange',
        kind: EXCHANGE_KIND,
        ledgerId,
      })
      .onConflictDoNothing();
    const [mode] = await db
      .select({ id: retailPaymentMode.id })
      .from(retailPaymentMode)
      .where(eq(retailPaymentMode.kind, EXCHANGE_KIND));
    if (!mode)
      throw new ConflictException(
        'Another payment mode uses the code EXCHANGE',
      );
    return mode.id;
  }
}
