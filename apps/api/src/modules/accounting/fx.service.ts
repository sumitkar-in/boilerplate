import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { and, count, desc, eq, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { AuditLogService } from '../../core/common/audit-log.service';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { fxRounding } from '../../core/config/fx.config';
import { currency, money, toMajorString } from '../../core/money';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AllocationsService } from './allocations.service';
import { voucherBranchCondition } from './branch-scope';
import { DraftApprovalService } from './draft-approval.service';
import { assertNature, PAID_FROM_NATURES } from './domain/invoice';
import { carriedValue, FxRuleError, toBase } from './domain/fx';
import type { FxInvoiceDto, FxSettleDto } from './dto/fx.dto';
import { acBill } from './entities/bill';
import { acFxDocument, acFxSettlement } from './entities/fx';
import { acLedger } from './entities/ledger';
import { acParty } from './entities/party';
import { acSettings, acVoucher } from './entities/voucher';
import { acVoucherType } from './entities/voucher-type';
import { InvoicesService } from './invoices.service';
import { PostingService } from './posting.service';
import { AccountingSettingsService } from './settings.service';

const describe = (minor: bigint, code: string, rate: string) =>
  `${code} ${toMajorString(money(minor, currency(code)))} at ${rate}`;

/** A settlement counts until its allocation is reversed. */
const STANDING = sql`NOT EXISTS (SELECT 1 FROM ac_bill_allocations r WHERE r.reversal_of_id = ${acFxSettlement.allocationId})`;

/**
 * Foreign-currency invoices and their payments (ADR 0129). The books stay in the base currency: this converts,
 * posts through the usual invoice and posting services, and remembers the foreign amounts beside the voucher.
 */
@Injectable()
export class FxService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly invoices: InvoicesService,
    private readonly posting: PostingService,
    private readonly allocations: AllocationsService,
    private readonly settings: AccountingSettingsService,
    private readonly approval: DraftApprovalService,
    private readonly access: BranchAccessService,
    private readonly audit: AuditLogService,
  ) {}

  async invoice(tenant: TenantContext, dto: FxInvoiceDto) {
    const base = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.baseCurrency(db),
    );
    if (dto.currency === base)
      throw new BadRequestException(
        `${base} is the base currency: enter an ordinary invoice`,
      );
    if (dto.kind === 'purchase' && !dto.billNo)
      throw new BadRequestException("Enter the vendor's invoice number");
    const mode = fxRounding();
    const items = dto.items.map((i) => {
      const minor = this.rule(() =>
        toBase(BigInt(i.foreignMinor), dto.currency, base, dto.rate, mode),
      );
      if (minor <= 0n)
        throw new BadRequestException(
          'A line is worth less than the smallest unit of the base currency',
        );
      return {
        ledgerId: i.ledgerId,
        amountMinor: minor.toString(),
        narration: i.narration,
        taxCodeId: i.taxCodeId,
        hsnCode: i.hsnCode,
        unitCode: i.unitCode,
        quantity: i.quantity,
      };
    });
    const foreignMinor = dto.items.reduce(
      (sum, i) => sum + BigInt(i.foreignMinor),
      0n,
    );
    const document = {
      currency: dto.currency,
      rate: dto.rate,
      foreignMinor,
    };
    const header = {
      partyId: dto.partyId,
      date: dto.date,
      dueDate: dto.dueDate,
      currency: base,
      branchId: dto.branchId,
      idempotencyKey: dto.idempotencyKey,
      // Carried on the voucher, so its PDF shows what was actually billed.
      narration: [describe(foreignMinor, dto.currency, dto.rate), dto.narration]
        .filter(Boolean)
        .join('. '),
      items,
    };
    const extension = {
      afterPost: async (tx: NodePgDatabase, voucher: { id: string }) => {
        await tx
          .insert(acFxDocument)
          .values({ voucherId: voucher.id, ...document });
      },
    };
    const posted =
      dto.kind === 'sales'
        ? await this.invoices.sales(tenant, header, extension)
        : await this.invoices.purchase(
            tenant,
            {
              ...header,
              billNo: dto.billNo!,
              reverseCharge: dto.reverseCharge,
            },
            undefined,
            undefined,
            extension,
          );
    // A replay must be of this very document: two rates can give the same base amounts.
    const [stored] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(acFxDocument)
        .where(eq(acFxDocument.voucherId, posted.id)),
    );
    if (
      !stored ||
      stored.currency !== dto.currency ||
      stored.rate !== dto.rate ||
      stored.foreignMinor !== foreignMinor
    )
      throw new ConflictException(
        'This idempotency key was already used for a different document',
      );
    return posted;
  }

  /** Posts the payment or receipt, the exchange difference in it, and allocates it to the bill, all or nothing. */
  async settle(tenant: TenantContext, billId: string, dto: FxSettleDto) {
    const hash = createHash('sha256')
      .update(
        JSON.stringify([
          billId,
          dto.date,
          dto.rate,
          dto.ledgerId,
          dto.foreignMinor,
        ]),
      )
      .digest('hex');
    const found = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.billWithDocument(db, billId),
    );
    await this.access.assertCanPost(tenant, found.branchId ?? undefined);
    const typeId = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const kind =
        found.bill.direction === 'receivable' ? 'receipt' : 'payment';
      const [type] = await db
        .select({ id: acVoucherType.id })
        .from(acVoucherType)
        .where(
          and(eq(acVoucherType.kind, kind), eq(acVoucherType.isActive, true)),
        )
        .orderBy(acVoucherType.code)
        .limit(1);
      if (!type) throw new ConflictException(`No active ${kind} voucher type`);
      return type.id;
    });
    await this.approval.assertDirectPost(tenant, typeId);

    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        // The bill row is locked first, the order ordinary allocation uses; it also serialises retries.
        await tx
          .select({ id: acBill.id })
          .from(acBill)
          .where(eq(acBill.id, billId))
          .for('update');
        const [done] = await tx
          .select()
          .from(acFxSettlement)
          .where(eq(acFxSettlement.idempotencyKey, dto.idempotencyKey));
        if (done) {
          if (done.requestHash !== hash)
            throw new ConflictException(
              'This idempotency key was already used for a different payment',
            );
          return { voucherId: done.voucherId, posted: undefined };
        }
        return this.post(tx, tenant, billId, dto, typeId, hash);
      }),
    );
    if (result.posted) {
      await this.posting.auditPosted(tenant, result.posted);
      await this.audit.log({
        tenantId: tenant.tenantId,
        userId: tenant.userId,
        action: 'accounting.fx.settled',
        metadata: { billId, voucherId: result.voucherId },
      });
    }
    return { voucherId: result.voucherId, replayed: !result.posted };
  }

  private async post(
    tx: NodePgDatabase,
    tenant: TenantContext,
    billId: string,
    dto: FxSettleDto,
    voucherTypeId: string,
    hash: string,
  ) {
    const { bill, document, branchId } = await this.billWithDocument(
      tx,
      billId,
    );
    const [reversed] = await tx
      .select({ id: acVoucher.id })
      .from(acVoucher)
      .where(eq(acVoucher.reversalOfId, bill.voucherId));
    if (reversed) throw new ConflictException('This bill has been reversed');
    const base = await this.baseCurrency(tx);
    const mode = fxRounding();
    const paidForeign = BigInt(dto.foreignMinor);
    const [settled] = await tx
      .select({
        total: sql<string>`COALESCE(SUM(${acFxSettlement.foreignMinor}), 0)::text`,
      })
      .from(acFxSettlement)
      .where(and(eq(acFxSettlement.billVoucherId, bill.voucherId), STANDING));
    const baseLeft = (
      await this.allocations.outstandingOfVouchers(tx, [bill.voucherId])
    ).get(bill.voucherId)!;
    const carried = this.rule(() =>
      carriedValue(
        {
          paid: paidForeign,
          foreignLeft: document.foreignMinor - BigInt(settled.total),
          foreignTotal: document.foreignMinor,
          baseTotal: bill.amountMinor,
          baseLeft,
        },
        base,
        mode,
      ),
    );
    const moved = this.rule(() =>
      toBase(paidForeign, document.currency, base, dto.rate, mode),
    );
    if (carried <= 0n || moved <= 0n)
      throw new BadRequestException(
        'The amount is worth less than the smallest unit of the base currency',
      );

    const [party] = await tx
      .select()
      .from(acParty)
      .where(eq(acParty.id, bill.partyId));
    const receivable = bill.direction === 'receivable';
    const partyLedgerId = receivable
      ? party?.receivableLedgerId
      : party?.payableLedgerId;
    if (!partyLedgerId)
      throw new ConflictException('The party has no ledger for this bill');
    const [ledger] = await tx
      .select({ nature: acLedger.nature })
      .from(acLedger)
      .where(eq(acLedger.id, dto.ledgerId));
    const { nature } = assertFound(ledger, 'Ledger');
    this.rule(() =>
      assertNature('The cash or bank ledger', nature, PAID_FROM_NATURES),
    );
    const [owned] = await tx
      .select({ id: acParty.id })
      .from(acParty)
      .where(
        or(
          eq(acParty.receivableLedgerId, dto.ledgerId),
          eq(acParty.payableLedgerId, dto.ledgerId),
        ),
      )
      .limit(1);
    if (owned)
      throw new BadRequestException(
        "A party's own ledger cannot be used as the cash or bank ledger",
      );

    // Receiving more base money than the bill is carried at, or paying less, is a gain.
    const gain = receivable ? moved - carried : carried - moved;
    const fxLedgerId = gain
      ? await this.settings.systemLedgerId(tx, 'fx_realised')
      : undefined;
    const posted = await this.posting.postWithin(tx, {
      voucherTypeId,
      voucherDate: dto.date,
      currency: base,
      narration: describe(paidForeign, document.currency, dto.rate),
      branchId: branchId ?? undefined,
      idempotencyKey: `fx-settle:${dto.idempotencyKey}`,
      actorId: tenant.userId,
      source: { type: 'fx_settlement', id: bill.id },
      lines: [
        {
          ledgerId: partyLedgerId,
          side: receivable ? 'credit' : 'debit',
          minor: carried,
        },
        {
          ledgerId: dto.ledgerId,
          side: receivable ? 'debit' : 'credit',
          minor: moved,
        },
        ...(fxLedgerId
          ? [
              {
                ledgerId: fxLedgerId,
                side: gain > 0n ? ('credit' as const) : ('debit' as const),
                minor: gain > 0n ? gain : -gain,
              },
            ]
          : []),
      ],
    });
    const [allocation] = await this.allocations.allocateWithin(
      tx,
      tenant,
      `fx:${dto.idempotencyKey}`,
      hash,
      {
        bill,
        voucherId: posted.voucher.id,
        lineNo: 1,
        voucherDate: dto.date,
        amount: carried,
      },
    );
    await tx.insert(acFxSettlement).values({
      voucherId: posted.voucher.id,
      billVoucherId: bill.voucherId,
      allocationId: allocation.id,
      currency: document.currency,
      rate: dto.rate,
      foreignMinor: paidForeign,
      idempotencyKey: dto.idempotencyKey,
      requestHash: hash,
    });
    return { voucherId: posted.voucher.id, posted };
  }

  /** Foreign bills, newest first, with what is left of each in both currencies. */
  async bills(tenant: TenantContext, q: { limit?: number; offset?: number }) {
    const scope = await this.access.scope(tenant);
    const limit = q.limit ?? 50;
    const offset = q.offset ?? 0;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const where = voucherBranchCondition(acBill.voucherId, undefined, scope);
      const [{ total }] = await db
        .select({ total: count() })
        .from(acFxDocument)
        .innerJoin(acBill, eq(acBill.voucherId, acFxDocument.voucherId))
        .where(where);
      const rows = await db
        .select({
          billId: acBill.id,
          billNo: acBill.billNo,
          billDate: acBill.billDate,
          dueDate: acBill.dueDate,
          direction: acBill.direction,
          partyName: acParty.name,
          voucherId: acBill.voucherId,
          currency: acFxDocument.currency,
          rate: acFxDocument.rate,
          foreignMinor: acFxDocument.foreignMinor,
          baseMinor: acBill.amountMinor,
          baseCurrency: acBill.currency,
          reversed: sql<boolean>`EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acBill.voucherId})`,
          foreignPaid: sql<string>`(SELECT COALESCE(SUM(s.foreign_minor), 0)::text FROM ac_fx_settlements s
            WHERE s.bill_voucher_id = ${acBill.voucherId} AND NOT EXISTS
              (SELECT 1 FROM ac_bill_allocations a WHERE a.reversal_of_id = s.allocation_id))`,
          basePaid: sql<string>`ac_net_allocated_to_bill(${acBill.id})::text`,
        })
        .from(acFxDocument)
        .innerJoin(acBill, eq(acBill.voucherId, acFxDocument.voucherId))
        .innerJoin(acParty, eq(acParty.id, acBill.partyId))
        .where(where)
        .orderBy(desc(acBill.billDate), desc(acBill.id))
        .limit(limit)
        .offset(offset);
      return {
        rows: rows.map(({ foreignPaid, basePaid, ...r }) => ({
          ...r,
          foreignMinor: r.foreignMinor.toString(),
          baseMinor: r.baseMinor.toString(),
          foreignOutstanding: r.reversed
            ? '0'
            : (r.foreignMinor - BigInt(foreignPaid)).toString(),
          baseOutstanding: r.reversed
            ? '0'
            : (r.baseMinor - BigInt(basePaid)).toString(),
        })),
        total,
        limit,
        offset,
      };
    });
  }

  private async billWithDocument(db: NodePgDatabase, billId: string) {
    const [row] = await db
      .select({
        bill: acBill,
        document: acFxDocument,
        branchId: acVoucher.branchId,
      })
      .from(acBill)
      .innerJoin(acFxDocument, eq(acFxDocument.voucherId, acBill.voucherId))
      .innerJoin(acVoucher, eq(acVoucher.id, acBill.voucherId))
      .where(eq(acBill.id, billId));
    if (!row) throw new NotFoundException('Foreign-currency bill not found');
    return row;
  }

  private async baseCurrency(db: NodePgDatabase): Promise<string> {
    const [row] = await db
      .select({ base: acSettings.baseCurrency })
      .from(acSettings);
    if (!row?.base)
      throw new ConflictException(
        'Set the accounting base currency before posting',
      );
    return row.base;
  }

  private rule<T>(run: () => T): T {
    try {
      return run();
    } catch (e) {
      if (e instanceof FxRuleError) throw new BadRequestException(e.message);
      // Unknown currency, rate or nature: the message says which.
      if (e instanceof Error) throw new BadRequestException(e.message);
      throw e;
    }
  }
}
