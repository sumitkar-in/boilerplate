import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { and, asc, desc, eq, isNull, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PgColumn } from 'drizzle-orm/pg-core';
import { assertFound } from '../../core/common/crud/crud.helpers';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingSettingsService, PostingService } from '../accounting';
import { assertVisible, inBranches } from './branch';
import type {
  CloseRegisterDto,
  OpenRegisterDto,
  RegisterMovementDto,
  TerminalDto,
} from './dto/register.dto';
import {
  retailRegisterMovement,
  retailRegisterSession,
  retailTerminal,
} from './entities/register';
import { retailAdvance } from './entities/billing';
import {
  retailBill,
  retailBillPayment,
  retailPaymentMode,
  retailReturn,
  retailReturnPayment,
} from './entities/retail';
import { RetailSettingsService } from './settings.service';

type Session = typeof retailRegisterSession.$inferSelect;

const money = (v: bigint | null) => v?.toString() ?? null;
const toApi = (s: Session) => ({
  ...s,
  openingMinor: s.openingMinor.toString(),
  expectedMinor: money(s.expectedMinor),
  countedMinor: money(s.countedMinor),
  differenceMinor:
    s.countedMinor === null || s.expectedMinor === null
      ? null
      : (s.countedMinor - s.expectedMinor).toString(),
});

/** A cashier's drawer from the opening float to the count at close. */
@Injectable()
export class RegisterService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: RetailSettingsService,
    private readonly accounting: AccountingSettingsService,
    private readonly posting: PostingService,
    private readonly access: BranchAccessService,
  ) {}

  /** The user's open drawer with what should be in it now, or null. */
  async assertOpen(tenant: TenantContext) {
    const [open] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: retailRegisterSession.id })
        .from(retailRegisterSession)
        .where(
          and(
            eq(retailRegisterSession.openedBy, tenant.userId),
            isNull(retailRegisterSession.closedAt),
          ),
        ),
    );
    if (!open)
      throw new ConflictException('Open your cash register to use the drawer');
  }

  async current(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select()
        .from(retailRegisterSession)
        .where(
          and(
            eq(retailRegisterSession.openedBy, tenant.userId),
            isNull(retailRegisterSession.closedAt),
          ),
        );
      if (!row) return { session: null };
      const totals = await this.totals(db, row);
      return {
        session: { ...toApi(row), expectedMinor: totals.expected.toString() },
        totals: Object.fromEntries(
          Object.entries(totals).map(([k, v]) => [k, v.toString()]),
        ),
      };
    });
  }

  async list(tenant: TenantContext, q: ListQueryDto) {
    const scope = await this.access.scope(tenant);
    const limit = q.limit ?? 20;
    const offset = q.offset ?? 0;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const where: SQL[] = inBranches(retailRegisterSession.branchId, scope);
      const rows = await db
        .select()
        .from(retailRegisterSession)
        .where(and(...where))
        .orderBy(
          desc(retailRegisterSession.openedAt),
          asc(retailRegisterSession.id),
        )
        .limit(limit)
        .offset(offset);
      const [agg] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(retailRegisterSession)
        .where(and(...where));
      return { rows: rows.map(toApi), total: agg.total, limit, offset };
    });
  }

  async open(tenant: TenantContext, dto: OpenRegisterDto) {
    const terminal = await this.terminalFor(tenant, dto.terminalId);
    const branchId = terminal ? terminal.branchId : dto.branchId;
    await this.access.assertCanPost(tenant, branchId);
    const { baseCurrency } = await this.accounting.get(tenant);
    if (!baseCurrency)
      throw new ConflictException('Set the base currency first');
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [mode] = await db
        .select()
        .from(retailPaymentMode)
        .where(eq(retailPaymentMode.id, dto.modeId));
      assertFound(mode, 'Payment mode');
      if (mode.kind !== 'cash')
        throw new BadRequestException('A drawer needs a cash payment mode');
      const [row] = await db
        .insert(retailRegisterSession)
        .values({
          till: terminal?.name ?? dto.till.trim(),
          terminalId: terminal?.id,
          branchId,
          modeId: dto.modeId,
          currency: baseCurrency,
          openingMinor: BigInt(dto.openingMinor),
          openedBy: tenant.userId,
        })
        .returning();
      return toApi(row);
    });
  }

  terminals(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(retailTerminal)
        .orderBy(asc(retailTerminal.name), asc(retailTerminal.id))
        .limit(200),
    );
  }

  addTerminal(tenant: TenantContext, dto: TerminalDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .insert(retailTerminal)
        .values({ name: dto.name.trim(), branchId: dto.branchId })
        .returning();
      return row;
    });
  }

  setTerminal(tenant: TenantContext, id: string, isActive: boolean) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .update(retailTerminal)
        .set({ isActive })
        .where(eq(retailTerminal.id, id))
        .returning();
      return assertFound(row, 'Terminal');
    });
  }

  /** The terminal a shift is opened on. Once any terminal is active, one must be named. */
  private async terminalFor(tenant: TenantContext, id?: string) {
    const active = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(retailTerminal).where(eq(retailTerminal.isActive, true)),
    );
    if (!id) {
      if (active.length > 0)
        throw new BadRequestException('Choose the terminal you are using');
      return null;
    }
    const found = active.find((t) => t.id === id);
    if (!found) throw new BadRequestException('That terminal is not in use');
    return found;
  }

  /** Cash put in or taken out that is not a sale: booked against the ledger set for it. */
  async move(tenant: TenantContext, id: string, dto: RegisterMovementDto) {
    const amount = BigInt(dto.amountMinor);
    if (amount <= 0n) throw new BadRequestException('Enter an amount');
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const session = await this.lock(tx, tenant, id);
        const [prior] = await tx
          .select()
          .from(retailRegisterMovement)
          .where(eq(retailRegisterMovement.idempotencyKey, dto.idempotencyKey));
        if (!prior) {
          const { cashMovementLedgerId } = await this.settings.read(tx);
          if (!cashMovementLedgerId)
            throw new ConflictException('Set the cash in and out ledger first');
          const voucherId = await this.post(tx, tenant, session, {
            amount,
            into: dto.direction === 'in',
            ledgerId: cashMovementLedgerId,
            narration: `Till ${session.till}: ${dto.reason}`,
            key: `${dto.idempotencyKey}:voucher`,
          });
          await tx.insert(retailRegisterMovement).values({
            sessionId: id,
            direction: dto.direction,
            amountMinor: amount,
            ledgerId: cashMovementLedgerId,
            reason: dto.reason,
            voucherId,
            idempotencyKey: dto.idempotencyKey,
            createdBy: tenant.userId,
          });
        }
        return { ok: true };
      }),
    );
  }

  /** Records the count. A difference is booked to the short and over ledger, and the drawer is then fixed. */
  async close(tenant: TenantContext, id: string, dto: CloseRegisterDto) {
    const counted = BigInt(dto.countedMinor);
    if (counted < 0n)
      throw new BadRequestException('The count cannot be negative');
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        // Waits for any sale still being saved against this drawer.
        const session = await this.lock(tx, tenant, id);
        const { expected } = await this.totals(tx, session);
        const difference = counted - expected;
        let voucherId: string | undefined;
        if (difference !== 0n) {
          const { cashDifferenceLedgerId } = await this.settings.read(tx);
          if (!cashDifferenceLedgerId)
            throw new ConflictException(
              'The count does not match: set the cash short and over ledger first',
            );
          voucherId = await this.post(tx, tenant, session, {
            amount: difference < 0n ? -difference : difference,
            into: difference > 0n,
            ledgerId: cashDifferenceLedgerId,
            narration: `Till ${session.till}: cash ${difference < 0n ? 'short' : 'over'}`,
            key: `register-close:${id}`,
          });
        }
        const [row] = await tx
          .update(retailRegisterSession)
          .set({
            closedAt: new Date(),
            closedBy: tenant.userId,
            expectedMinor: expected,
            countedMinor: counted,
            differenceVoucherId: voucherId,
            note: dto.note,
          })
          .where(eq(retailRegisterSession.id, id))
          .returning();
        return toApi(row);
      }),
    );
  }

  /** The open session, locked for this transaction. Another cashier's needs the settings permission. */
  private async lock(
    tx: NodePgDatabase,
    tenant: TenantContext,
    id: string,
  ): Promise<Session> {
    const scope = await this.access.scope(tenant);
    const [row] = await tx
      .select()
      .from(retailRegisterSession)
      .where(eq(retailRegisterSession.id, id))
      .for('update');
    assertFound(row, 'Register session');
    assertVisible(scope, row.branchId, 'Register session');
    if (
      row.openedBy !== tenant.userId &&
      !tenant.permissions.has('retail:settings:update')
    )
      throw new ForbiddenException('This drawer is another cashier’s');
    if (row.closedAt) throw new ConflictException('This register is closed');
    return row;
  }

  private async post(
    tx: NodePgDatabase,
    tenant: TenantContext,
    session: Session,
    m: {
      amount: bigint;
      into: boolean;
      ledgerId: string;
      narration: string;
      key: string;
    },
  ): Promise<string> {
    const [mode] = await tx
      .select()
      .from(retailPaymentMode)
      .where(eq(retailPaymentMode.id, session.modeId));
    const posted = await this.posting.postWithin(tx, {
      voucherTypeId: await this.accounting.voucherTypeIdOfKind(tx, 'journal'),
      voucherDate: new Date().toISOString().slice(0, 10),
      currency: session.currency,
      narration: m.narration,
      branchId: session.branchId ?? undefined,
      idempotencyKey: m.key,
      source: { type: 'retail_register', id: session.id },
      actorId: tenant.userId,
      lines: [
        {
          ledgerId: m.into ? mode.ledgerId : m.ledgerId,
          side: 'debit',
          minor: m.amount,
          narration: m.narration,
        },
        {
          ledgerId: m.into ? m.ledgerId : mode.ledgerId,
          side: 'credit',
          minor: m.amount,
          narration: m.narration,
        },
      ],
    });
    return posted.voucher.id;
  }

  /** Cash movements stamped with this drawer. */
  private async totals(db: NodePgDatabase, s: Session) {
    const total = (column: PgColumn) =>
      sql<string>`coalesce(sum(${column}), 0)::text`;
    const cash = (modeId: PgColumn) =>
      and(eq(retailPaymentMode.id, modeId), eq(retailPaymentMode.kind, 'cash'));
    const of = (rows: Array<{ total: string }>) =>
      BigInt(rows[0]?.total ?? '0');

    const billCash = async (stamp: PgColumn) =>
      of(
        await db
          .select({ total: total(retailBillPayment.amountMinor) })
          .from(retailBillPayment)
          .innerJoin(retailBill, eq(retailBill.id, retailBillPayment.billId))
          .innerJoin(retailPaymentMode, cash(retailBillPayment.modeId))
          .where(eq(stamp, s.id)),
      );
    const sales = await billCash(retailBill.registerSessionId);
    const returned = await billCash(retailBill.returnSessionId);
    const refunds = of(
      await db
        .select({ total: total(retailReturnPayment.amountMinor) })
        .from(retailReturnPayment)
        .innerJoin(
          retailReturn,
          eq(retailReturn.id, retailReturnPayment.returnId),
        )
        .innerJoin(retailPaymentMode, cash(retailReturnPayment.modeId))
        .where(eq(retailReturn.registerSessionId, s.id)),
    );
    const advances = of(
      await db
        .select({ total: total(retailAdvance.amountMinor) })
        .from(retailAdvance)
        .innerJoin(retailPaymentMode, cash(retailAdvance.modeId))
        .where(eq(retailAdvance.registerSessionId, s.id)),
    );
    const moved = async (direction: 'in' | 'out') =>
      of(
        await db
          .select({ total: total(retailRegisterMovement.amountMinor) })
          .from(retailRegisterMovement)
          .where(
            and(
              eq(retailRegisterMovement.sessionId, s.id),
              eq(retailRegisterMovement.direction, direction),
            ),
          ),
      );
    const paidIn = await moved('in');
    const paidOut = await moved('out');
    return {
      opening: s.openingMinor,
      sales,
      advances,
      paidIn,
      refunds: refunds + returned,
      paidOut,
      expected:
        s.openingMinor +
        sales +
        advances +
        paidIn -
        refunds -
        returned -
        paidOut,
    };
  }
}
