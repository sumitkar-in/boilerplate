import { MemberAccessService } from '../../core/tenants/member-access.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, asc, desc, eq, inArray, lte, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type {
  CashCountDto,
  PettyCashDto,
  ReplenishDto,
  UpdatePettyCashDto,
} from './dto/petty-cash.dto';
import { acLedger } from './entities/ledger';
import { acPettyCash, acPettyCashCount } from './entities/petty-cash';
import { acSettings } from './entities/voucher';
import { acVoucherType } from './entities/voucher-type';
import { acVoucherDraft } from './entities/voucher-draft';
import { cashLedgers } from './cash-ledgers';
import { acVoucher, acVoucherLine } from './entities/voucher';
import { PostingService, type PostResult } from './posting.service';
import { VoucherDraftsService } from './voucher-drafts.service';

type Box = typeof acPettyCash.$inferSelect;
type Movement = { debit: string; credit: string; minor: bigint };

/** Petty cash boxes. Spending is an expense entry paid from the box's ledger. */
@Injectable()
export class PettyCashService {
  constructor(
    private readonly members: MemberAccessService,
    private readonly tenantDb: TenantDbService,
    private readonly posting: PostingService,
    private readonly drafts: VoucherDraftsService,
  ) {}

  async findAll(tenant: TenantContext, query: ListQueryDto) {
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, acPettyCash, query, {
        fields: { name: acPettyCash.name, createdAt: acPettyCash.createdAt },
        searchFields: ['name'],
        defaultSort: { field: 'name', direction: 'asc' },
      }),
    );
    const rows = await Promise.all(
      page.rows.map(async (box) => ({
        ...toApi(box),
        balanceMinor: (
          await this.tenantDb.withTenantDb(tenant, (db) =>
            this.balance(db, box.ledgerId),
          )
        ).toString(),
      })),
    );
    return { ...page, rows };
  }

  private async assertMember(tenant: TenantContext, userId?: string) {
    if (userId && !(await this.members.resolve(tenant.tenantId, userId)))
      throw new BadRequestException('The custodian must be an active member');
  }

  async create(tenant: TenantContext, dto: PettyCashDto) {
    await this.assertMember(tenant, dto.custodianUserId);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [ledger] = await db
        .select()
        .from(acLedger)
        .where(eq(acLedger.id, dto.ledgerId));
      if (
        !ledger?.isActive ||
        ledger.nature !== 'asset' ||
        !(await cashLedgers(db)).some((c) => c.id === ledger.id)
      )
        throw new BadRequestException('Choose an active cash ledger');
      const [row] = await db
        .insert(acPettyCash)
        .values({
          name: dto.name,
          ledgerId: dto.ledgerId,
          floatMinor: positive(dto.floatMinor),
          custodianUserId: dto.custodianUserId ?? tenant.userId,
        })
        .returning();
      return toApi(row);
    });
  }

  async update(tenant: TenantContext, id: string, dto: UpdatePettyCashDto) {
    await this.assertMember(tenant, dto.custodianUserId);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(acPettyCash)
        .set({
          isActive: dto.isActive,
          custodianUserId: dto.custodianUserId,
          floatMinor:
            dto.floatMinor === undefined ? undefined : positive(dto.floatMinor),
        })
        .where(eq(acPettyCash.id, id))
        .returning(),
    );
    return toApi(assertFound(row, 'Petty cash box'));
  }

  /** A contra from cash or bank into the box, never above its float. */
  replenish(tenant: TenantContext, id: string, dto: ReplenishDto) {
    const key = `petty-replenish:${id}:${dto.idempotencyKey}`;
    return this.locked(tenant, id, async (tx, box) => {
      const repeat = await this.byKey(tx, key);
      if (repeat) return { value: repeat.id };
      await this.assertNonePending(tx, box, 'contra');
      const room = box.floatMinor - (await this.balance(tx, box.ledgerId));
      const amount = dto.amountMinor ? BigInt(dto.amountMinor) : room;
      if (amount <= 0n || amount > room)
        throw new ConflictException(
          'The amount must be above zero and within the float',
        );
      const moved = await this.move(tenant, tx, 'contra', dto.date, key, {
        debit: box.ledgerId,
        credit: dto.fromLedgerId,
        minor: amount,
      });
      return { value: moved.id, posted: moved.posted };
    });
  }

  /** Records what was counted; any difference from the books is posted to the mapped ledger. */
  count(tenant: TenantContext, id: string, dto: CashCountDto) {
    return this.locked(tenant, id, async (tx, box) => {
      const [prior] = await tx
        .select()
        .from(acPettyCashCount)
        .where(eq(acPettyCashCount.clientKey, dto.idempotencyKey));
      if (prior) return { value: countToApi(prior) };
      await this.assertNonePending(tx, box, 'journal');
      const book = await this.balance(tx, box.ledgerId, dto.date);
      const counted = BigInt(dto.countedMinor);
      const moved =
        counted === book
          ? undefined
          : await this.postDifference(tenant, tx, box, dto, counted - book);
      const [row] = await tx
        .insert(acPettyCashCount)
        .values({
          pettyCashId: id,
          countDate: dto.date,
          bookMinor: book,
          countedMinor: counted,
          note: dto.note,
          draftId: moved?.id,
          countedBy: tenant.userId,
          clientKey: dto.idempotencyKey,
        })
        .returning();
      return { value: countToApi(row), posted: moved?.posted };
    });
  }

  async counts(tenant: TenantContext, id: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(acPettyCashCount)
        .where(eq(acPettyCashCount.pettyCashId, id))
        .orderBy(desc(acPettyCashCount.createdAt))
        .limit(50),
    );
    return rows.map(countToApi);
  }

  private async postDifference(
    tenant: TenantContext,
    tx: NodePgDatabase,
    box: Box,
    dto: CashCountDto,
    difference: bigint,
  ) {
    const [settings] = await tx
      .select({ ledger: acSettings.cashDifferenceLedgerId })
      .from(acSettings);
    if (!settings?.ledger)
      throw new ConflictException(
        'Set the cash difference account in Accounting settings first',
      );
    const over = difference > 0n;
    return this.move(
      tenant,
      tx,
      'journal',
      dto.date,
      `petty-count:${box.id}:${dto.idempotencyKey}`,
      {
        debit: over ? box.ledgerId : settings.ledger,
        credit: over ? settings.ledger : box.ledgerId,
        minor: over ? difference : -difference,
      },
    );
  }

  private async move(
    tenant: TenantContext,
    tx: NodePgDatabase,
    kind: 'contra' | 'journal',
    date: string,
    key: string,
    m: Movement,
  ) {
    const [type] = await tx
      .select({ id: acVoucherType.id })
      .from(acVoucherType)
      .where(
        and(eq(acVoucherType.kind, kind), eq(acVoucherType.isActive, true)),
      )
      .orderBy(asc(acVoucherType.code))
      .limit(1);
    const [settings] = await tx
      .select({ currency: acSettings.baseCurrency })
      .from(acSettings);
    if (!type || !settings?.currency)
      throw new ConflictException(
        'Set the base currency and the default voucher types first',
      );
    const minor = m.minor.toString();
    return this.drafts.moveWithin(tenant, tx, kind, {
      voucherTypeId: type.id,
      voucherDate: date,
      currency: settings.currency,
      clientKey: key,
      lines: [
        { ledgerId: m.debit, side: 'debit', minor },
        { ledgerId: m.credit, side: 'credit', minor },
      ],
    });
  }

  /**
   * One movement of a box at a time, so two top-ups cannot both fit the same room. Everything happens on the
   * locking transaction; the audit entry is written after it commits.
   */
  private async locked<T>(
    tenant: TenantContext,
    id: string,
    run: (
      tx: NodePgDatabase,
      box: Box,
    ) => Promise<{ value: T; posted?: PostResult }>,
  ): Promise<T> {
    const done = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [box] = await tx
          .select()
          .from(acPettyCash)
          .where(eq(acPettyCash.id, id))
          .for('no key update');
        assertFound(box, 'Petty cash box');
        if (!box.isActive) throw new ConflictException('This box is closed');
        return run(tx, box);
      }),
    );
    if (done.posted) await this.posting.auditPosted(tenant, done.posted);
    return done.value;
  }

  /** A movement still waiting would make the book balance read short of what it will be. */
  private async assertNonePending(
    tx: NodePgDatabase,
    box: Box,
    kind: 'contra' | 'journal',
  ) {
    const touches = JSON.stringify([{ ledgerId: box.ledgerId }]);
    const [pending] = await tx
      .select({ id: acVoucherDraft.id })
      .from(acVoucherDraft)
      .where(
        and(
          eq(acVoucherDraft.kind, kind),
          inArray(acVoucherDraft.status, ['draft', 'submitted', 'failed']),
          sql`${acVoucherDraft.payload} -> 'lines' @> ${touches}::jsonb`,
          sql`${acVoucherDraft.payload} ->> 'clientKey' LIKE 'petty-%'`,
        ),
      )
      .limit(1);
    if (pending)
      throw new ConflictException(
        'An earlier movement of this box is still waiting: post or cancel it first',
      );
  }

  private async byKey(tx: NodePgDatabase, key: string) {
    const [row] = await tx
      .select({ id: acVoucherDraft.id })
      .from(acVoucherDraft)
      .where(sql`${acVoucherDraft.payload} ->> 'clientKey' = ${key}`);
    return row;
  }

  private async balance(db: NodePgDatabase, ledgerId: string, to?: string) {
    const [row] = await db
      .select({
        net: sql<string>`coalesce(sum(${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor}), 0)::text`,
      })
      .from(acVoucherLine)
      .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
      .where(
        and(
          eq(acVoucherLine.ledgerId, ledgerId),
          to ? lte(acVoucher.voucherDate, to) : undefined,
        ),
      );
    return BigInt(row.net);
  }
}

function positive(minor: string) {
  const value = BigInt(minor);
  if (value <= 0n)
    throw new BadRequestException('The float must be above zero');
  return value;
}

const toApi = (box: Box) => ({
  ...box,
  floatMinor: box.floatMinor.toString(),
});
const countToApi = (row: typeof acPettyCashCount.$inferSelect) => ({
  ...row,
  bookMinor: row.bookMinor.toString(),
  countedMinor: row.countedMinor.toString(),
});
