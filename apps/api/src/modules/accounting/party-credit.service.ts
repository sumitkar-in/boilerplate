import { ConflictException, Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { AuditLogService } from '../../core/common/audit-log.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { creditWarning, type CreditWarning } from './domain/credit';
import type { PartyCreditDto } from './dto/party-credit.dto';
import { acParty } from './entities/party';
import { acPartyCredit } from './entities/party-credit';
import { acSettings, acVoucher, acVoucherLine } from './entities/voucher';

type Db = NodePgDatabase;

export const creditToApi = (
  partyId: string,
  r?: typeof acPartyCredit.$inferSelect,
) => ({
  partyId,
  creditLimitMinor: r?.creditLimitMinor?.toString() ?? null,
  currency: r?.currency ?? null,
  creditDays: r?.creditDays ?? null,
});

/** Credit limit and credit days of a party. The limit only ever warns; credit days default a bill's due date. */
@Injectable()
export class PartyCreditService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly audit: AuditLogService,
  ) {}

  get(tenant: TenantContext, partyId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [party] = await db
        .select({ id: acParty.id })
        .from(acParty)
        .where(eq(acParty.id, partyId));
      assertFound(party, 'Party');
      return creditToApi(partyId, await this.row(db, partyId));
    });
  }

  async put(tenant: TenantContext, partyId: string, dto: PartyCreditDto) {
    const saved = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [party] = await tx
          .select({ id: acParty.id })
          .from(acParty)
          .where(eq(acParty.id, partyId))
          .for('update');
        assertFound(party, 'Party');
        const current = await this.row(tx, partyId);
        const limit =
          dto.creditLimitMinor === undefined
            ? (current?.creditLimitMinor ?? null)
            : dto.creditLimitMinor === null
              ? null
              : BigInt(dto.creditLimitMinor);
        const days =
          dto.creditDays === undefined
            ? (current?.creditDays ?? null)
            : dto.creditDays;
        let currency = current?.currency ?? null;
        if (limit === null) currency = null;
        else if (dto.creditLimitMinor !== undefined) {
          const [s] = await tx
            .select({ c: acSettings.baseCurrency })
            .from(acSettings);
          if (!s?.c) {
            throw new ConflictException(
              'Set the accounting base currency before setting a credit limit',
            );
          }
          currency = s.c;
        }
        const values = {
          creditLimitMinor: limit,
          currency,
          creditDays: days,
        };
        const [row] = await tx
          .insert(acPartyCredit)
          .values({ partyId, ...values })
          .onConflictDoUpdate({
            target: acPartyCredit.partyId,
            set: { ...values, updatedAt: sql`now()` },
          })
          .returning();
        return row;
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.party.credit',
      metadata: { partyId, fields: Object.keys(dto) },
    });
    return creditToApi(partyId, saved);
  }

  /**
   * What the customer owes now and may owe at most. `lock` holds the party's row to the end of the caller's
   * transaction, so two credit sales cannot both pass the same limit.
   */
  async standing(db: Db, partyId: string, lock = false) {
    const query = db
      .select({ ledgerId: acParty.receivableLedgerId })
      .from(acParty)
      .where(eq(acParty.id, partyId));
    const [party] = lock ? await query.for('update') : await query;
    assertFound(party, 'Party');
    const credit = await this.row(db, partyId);
    const [sum] = party.ledgerId
      ? await db
          .select({
            net: sql<string>`coalesce(sum(${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor}), 0)`,
          })
          .from(acVoucherLine)
          .where(eq(acVoucherLine.ledgerId, party.ledgerId))
      : [];
    return {
      outstandingMinor: BigInt(sum?.net ?? '0'),
      limitMinor: credit?.creditLimitMinor ?? null,
      limitCurrency: credit?.currency ?? null,
    };
  }

  /** What is owed to a supplier now. */
  async payable(db: Db, partyId: string): Promise<bigint> {
    const [party] = await db
      .select({ ledgerId: acParty.payableLedgerId })
      .from(acParty)
      .where(eq(acParty.id, partyId));
    assertFound(party, 'Party');
    if (!party.ledgerId) return 0n;
    const [sum] = await db
      .select({
        net: sql<string>`coalesce(sum(${acVoucherLine.creditMinor} - ${acVoucherLine.debitMinor}), 0)`,
      })
      .from(acVoucherLine)
      .where(eq(acVoucherLine.ledgerId, party.ledgerId));
    return BigInt(sum?.net ?? '0');
  }

  /** The party's credit days, or null when it has none. */
  async creditDays(db: Db, partyId: string): Promise<number | null> {
    return (await this.row(db, partyId))?.creditDays ?? null;
  }

  /**
   * The warning for a sales invoice, worked out as the party's receivable stood right after that voucher
   * (vouchers are immutable, so a replay gives the same answer). Customers only: the receivable ledger.
   */
  async warningsFor(
    db: Db,
    a: { partyId: string; voucherId: string; currency: string },
  ): Promise<CreditWarning[]> {
    const credit = await this.row(db, a.partyId);
    if (credit?.creditLimitMinor == null) return [];
    const [party] = await db
      .select({ ledgerId: acParty.receivableLedgerId })
      .from(acParty)
      .where(eq(acParty.id, a.partyId));
    if (!party?.ledgerId) return [];
    const [at] = await db
      .select({ createdAt: acVoucher.createdAt })
      .from(acVoucher)
      .where(eq(acVoucher.id, a.voucherId));
    assertFound(at, 'Voucher');
    const [sum] = await db
      .select({
        net: sql<string>`coalesce(sum(${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor}), 0)`,
      })
      .from(acVoucherLine)
      .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
      .where(
        and(
          eq(acVoucherLine.ledgerId, party.ledgerId),
          sql`(${acVoucher.createdAt}, ${acVoucher.id}) <= (${at.createdAt}, ${a.voucherId})`,
        ),
      );
    const w = creditWarning({
      limitMinor: credit.creditLimitMinor,
      limitCurrency: credit.currency,
      exposureMinor: BigInt(sum?.net ?? '0'),
      currency: a.currency,
    });
    return w ? [w] : [];
  }

  private async row(db: Db, partyId: string) {
    const [r] = await db
      .select()
      .from(acPartyCredit)
      .where(eq(acPartyCredit.partyId, partyId));
    return r;
  }
}

export const warningToApi = (w: CreditWarning) => ({
  ...w,
  limitMinor: w.limitMinor.toString(),
  exposureMinor: w.exposureMinor.toString(),
});
