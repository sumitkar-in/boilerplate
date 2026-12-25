import type { BranchListQueryDto } from './dto/list.dto';
import { RegisterClaimService } from './register-claim.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { NumberingService } from '../../core/numbering';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  AccountingSettingsService,
  AllocationsService,
  PostingService,
} from '../accounting';
import { assertVisible, inBranches } from './branch';
import type { AdvanceDto, ApplyAdvanceDto } from './dto/billing.dto';
import { retailAdvance } from './entities/billing';
import {
  EXCHANGE_KIND,
  retailBill,
  retailPaymentMode,
} from './entities/retail';
import { RetailSettingsService } from './settings.service';

const LIST: ListQueryConfig = {
  fields: {
    number: retailAdvance.number,
    advanceDate: retailAdvance.advanceDate,
    createdAt: retailAdvance.createdAt,
  },
  searchFields: ['number'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

/** The receipt voucher is Dr money, Cr customer: the credit line, the second, is what gets matched to bills. */
const CUSTOMER_LINE = 2;

/** The most open bills offered when matching an advance. */
const OPEN_BILLS_SHOWN = 50;

const toApi = (a: typeof retailAdvance.$inferSelect) => ({
  ...a,
  amountMinor: a.amountMinor.toString(),
});

/** Money taken from a customer before the bill: a receipt on account, matched to a credit bill later. */
@Injectable()
export class AdvancesService {
  constructor(
    private readonly register: RegisterClaimService,
    private readonly tenantDb: TenantDbService,
    private readonly settings: RetailSettingsService,
    private readonly accounting: AccountingSettingsService,
    private readonly posting: PostingService,
    private readonly allocations: AllocationsService,
    private readonly numbering: NumberingService,
    private readonly access: BranchAccessService,
  ) {}

  async create(
    tenant: TenantContext,
    dto: AdvanceDto,
    /** Set for money that did not come over the counter. */
    offCounter = false,
  ) {
    await this.access.assertCanPost(tenant, dto.branchId);
    const amount = BigInt(dto.amountMinor);
    if (amount <= 0n) throw new BadRequestException('Enter an amount');
    const { baseCurrency } = await this.accounting.get(tenant);
    if (!baseCurrency)
      throw new ConflictException('Set the base currency first');
    const hash = createHash('sha256')
      .update(JSON.stringify({ ...dto, idempotencyKey: undefined }))
      .digest('hex');
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [prior] = await tx
          .select()
          .from(retailAdvance)
          .where(eq(retailAdvance.idempotencyKey, dto.idempotencyKey));
        if (prior) {
          if (prior.requestHash !== hash)
            throw new ConflictException(
              'This idempotency key was used for a different advance',
            );
          return { ...toApi(prior), replayed: true };
        }
        const [mode] = await tx
          .select()
          .from(retailPaymentMode)
          .where(eq(retailPaymentMode.id, dto.modeId));
        assertFound(mode, 'Payment mode');
        if (mode.kind === EXCHANGE_KIND)
          throw new BadRequestException('This mode belongs to the system');
        const registerSessionId = offCounter
          ? null
          : await this.register.claim(tx, tenant, dto.branchId, [dto.modeId]);
        const cfg = await this.settings.read(tx);
        const id = randomUUID();
        const { formatted } = await this.numbering.next(
          tx,
          'retail.advance',
          '',
          { prefix: cfg.advancePrefix, padding: cfg.codePadding },
        );
        const narration = `Advance ${formatted}`;
        const voucher = await this.posting.postWithin(tx, {
          voucherTypeId: await this.accounting.voucherTypeIdOfKind(
            tx,
            'receipt',
          ),
          voucherDate: dto.advanceDate,
          currency: baseCurrency,
          narration,
          branchId: dto.branchId,
          idempotencyKey: `${dto.idempotencyKey}:voucher`,
          source: { type: 'retail_advance', id },
          actorId: tenant.userId,
          lines: [
            {
              ledgerId: mode.ledgerId,
              side: 'debit',
              minor: amount,
              narration,
            },
            {
              ledgerId: await this.accounting.receivableLedgerId(
                tx,
                dto.partyId,
              ),
              side: 'credit',
              minor: amount,
              narration,
            },
          ],
        });
        const [row] = await tx
          .insert(retailAdvance)
          .values({
            id,
            number: formatted,
            advanceDate: dto.advanceDate,
            partyId: dto.partyId,
            branchId: dto.branchId,
            modeId: dto.modeId,
            currency: baseCurrency,
            amountMinor: amount,
            voucherId: voucher.voucher.id,
            note: dto.note,
            reference: dto.reference,
            idempotencyKey: dto.idempotencyKey,
            requestHash: hash,
            createdBy: tenant.userId,
            registerSessionId,
          })
          .returning();
        return { ...toApi(row), replayed: false };
      }),
    );
  }

  async list(tenant: TenantContext, q: BranchListQueryDto) {
    const scope = await this.access.scope(tenant);
    const chosen = q.branchId
      ? inBranches(retailAdvance.branchId, [q.branchId])
      : [];
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const page = await listAndCount(db, retailAdvance, q, LIST, [
        ...inBranches(retailAdvance.branchId, scope),
        ...chosen,
      ]);
      const used = await this.allocations.settledFrom(
        db,
        page.rows.map((r) => r.voucherId),
        CUSTOMER_LINE,
      );
      return {
        ...page,
        rows: page.rows.map((r) => ({
          ...toApi(r),
          usedMinor: (used.get(r.voucherId) ?? 0n).toString(),
        })),
      };
    });
  }

  /** The customer's credit bills that still have something to pay. */
  async openBills(tenant: TenantContext, id: string) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [advance] = await db
        .select()
        .from(retailAdvance)
        .where(eq(retailAdvance.id, id));
      assertFound(advance, 'Advance');
      assertVisible(scope, advance.branchId, 'Advance');
      const bills = await db
        .select()
        .from(retailBill)
        .where(
          and(
            eq(retailBill.partyId, advance.partyId),
            eq(retailBill.status, 'posted'),
            ...inBranches(retailBill.branchId, scope),
          ),
        )
        .orderBy(desc(retailBill.createdAt))
        .limit(OPEN_BILLS_SHOWN);
      const due = await this.allocations.outstandingOfVouchers(
        db,
        bills.map((b) => b.voucherId),
      );
      return bills
        .filter((b) => (due.get(b.voucherId) ?? 0n) > 0n)
        .map((b) => ({
          id: b.id,
          number: b.number,
          dueMinor: due.get(b.voucherId)!.toString(),
        }));
    });
  }

  /** Matches part of an advance to a credit bill of the same customer. */
  async apply(tenant: TenantContext, id: string, dto: ApplyAdvanceDto) {
    const scope = await this.access.scope(tenant);
    const found = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [advance] = await db
        .select()
        .from(retailAdvance)
        .where(eq(retailAdvance.id, id));
      assertFound(advance, 'Advance');
      assertVisible(scope, advance.branchId, 'Advance');
      const [bill] = await db
        .select()
        .from(retailBill)
        .where(eq(retailBill.id, dto.billId));
      assertFound(bill, 'Bill');
      assertVisible(scope, bill.branchId, 'Bill');
      const open = await this.allocations.billOfVoucher(db, bill.voucherId);
      return { advance, open };
    });
    if (!found.open)
      throw new ConflictException('That bill has nothing left to pay');
    return this.allocations.allocate(tenant, found.open.id, {
      settlementVoucherId: found.advance.voucherId,
      settlementLineNo: CUSTOMER_LINE,
      amountMinor: dto.amountMinor,
      idempotencyKey: dto.idempotencyKey,
    });
  }
}
