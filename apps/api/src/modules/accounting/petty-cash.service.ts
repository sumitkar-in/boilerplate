import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import type { VoucherKind } from '@boilerplate/contracts';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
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
import { ReportsService } from './reports.service';
import { VoucherDraftsService } from './voucher-drafts.service';

type Box = typeof acPettyCash.$inferSelect;
type Movement = { debit: string; credit: string; minor: bigint };

/** Petty cash boxes. Spending is an expense entry paid from the box's ledger. */
@Injectable()
export class PettyCashService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly reports: ReportsService,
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
        balanceMinor: (await this.balance(tenant, box.ledgerId)).toString(),
      })),
    );
    return { ...page, rows };
  }

  create(tenant: TenantContext, dto: PettyCashDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [ledger] = await db
        .select()
        .from(acLedger)
        .where(eq(acLedger.id, dto.ledgerId));
      if (!ledger?.isActive || ledger.nature !== 'asset')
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
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(acPettyCash)
        .set({
          isActive: dto.isActive,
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
    return this.locked(tenant, id, async (box) => {
      const key = `petty-replenish:${id}:${dto.idempotencyKey}`;
      const room = box.floatMinor - (await this.balance(tenant, box.ledgerId));
      const amount = dto.amountMinor ? BigInt(dto.amountMinor) : room;
      await this.assertNonePending(tenant, box, key);
      const repeat = await this.byKey(tenant, key);
      if (!repeat && (amount <= 0n || amount > room))
        throw new ConflictException(
          'The amount must be above zero and within the float',
        );
      return this.move(tenant, 'contra', dto.date, key, {
        debit: box.ledgerId,
        credit: dto.fromLedgerId,
        minor: amount,
      });
    });
  }

  /** Records what was counted; any difference from the books is posted to the mapped ledger. */
  count(tenant: TenantContext, id: string, dto: CashCountDto) {
    return this.locked(tenant, id, async (box) => {
      const [prior] = await this.tenantDb.withTenantDb(tenant, (db) =>
        db
          .select()
          .from(acPettyCashCount)
          .where(eq(acPettyCashCount.clientKey, dto.idempotencyKey)),
      );
      if (prior) return countToApi(prior);
      const book = await this.balance(tenant, box.ledgerId, dto.date);
      const counted = BigInt(dto.countedMinor);
      const draftId =
        counted === book
          ? null
          : await this.postDifference(tenant, box, dto, counted - book);
      const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
        db
          .insert(acPettyCashCount)
          .values({
            pettyCashId: id,
            countDate: dto.date,
            bookMinor: book,
            countedMinor: counted,
            note: dto.note,
            draftId,
            countedBy: tenant.userId,
            clientKey: dto.idempotencyKey,
          })
          .returning(),
      );
      return countToApi(row);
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
    box: Box,
    dto: CashCountDto,
    difference: bigint,
  ) {
    const [settings] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select({ ledger: acSettings.cashDifferenceLedgerId }).from(acSettings),
    );
    if (!settings?.ledger)
      throw new ConflictException(
        'Set the cash difference account in Accounting settings first',
      );
    const over = difference > 0n;
    return this.move(
      tenant,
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
    kind: VoucherKind & ('contra' | 'journal'),
    date: string,
    key: string,
    m: Movement,
  ) {
    const { typeId, currency } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => {
        const [type] = await db
          .select({ id: acVoucherType.id })
          .from(acVoucherType)
          .where(
            and(eq(acVoucherType.kind, kind), eq(acVoucherType.isActive, true)),
          )
          .orderBy(asc(acVoucherType.code))
          .limit(1);
        const [settings] = await db
          .select({ currency: acSettings.baseCurrency })
          .from(acSettings);
        if (!type || !settings?.currency)
          throw new ConflictException(
            'Set the base currency and the default voucher types first',
          );
        return { typeId: type.id, currency: settings.currency };
      },
    );
    const minor = m.minor.toString();
    const draft = await this.drafts.fromTemplate(
      tenant,
      kind,
      {
        voucherTypeId: typeId,
        voucherDate: date,
        currency,
        lines: [
          { ledgerId: m.debit, side: 'debit', minor },
          { ledgerId: m.credit, side: 'credit', minor },
        ],
      },
      date,
      key,
    );
    await this.drafts.finish(tenant, draft);
    return draft.id;
  }

  /** One movement of a box at a time, so two top-ups cannot both fit the same room. */
  private async locked<T>(
    tenant: TenantContext,
    id: string,
    run: (box: Box) => Promise<T>,
  ): Promise<T> {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [box] = await tx
          .select()
          .from(acPettyCash)
          .where(eq(acPettyCash.id, id))
          .for('no key update');
        assertFound(box, 'Petty cash box');
        if (!box.isActive) throw new ConflictException('This box is closed');
        return run(box);
      }),
    );
  }

  private async assertNonePending(
    tenant: TenantContext,
    box: Box,
    key: string,
  ) {
    const into = JSON.stringify([{ ledgerId: box.ledgerId, side: 'debit' }]);
    const [pending] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: acVoucherDraft.id })
        .from(acVoucherDraft)
        .where(
          and(
            eq(acVoucherDraft.kind, 'contra'),
            inArray(acVoucherDraft.status, ['draft', 'submitted', 'failed']),
            sql`${acVoucherDraft.payload} -> 'lines' @> ${into}::jsonb`,
            sql`${acVoucherDraft.payload} ->> 'clientKey' IS DISTINCT FROM ${key}`,
          ),
        )
        .limit(1),
    );
    if (pending)
      throw new ConflictException(
        'A top-up of this box is still waiting: post or cancel it first',
      );
  }

  private async byKey(tenant: TenantContext, key: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: acVoucherDraft.id })
        .from(acVoucherDraft)
        .where(sql`${acVoucherDraft.payload} ->> 'clientKey' = ${key}`),
    );
    return row;
  }

  private async balance(tenant: TenantContext, ledgerId: string, to?: string) {
    const { closing } = await this.reports.ledger(tenant, {
      ledgerId,
      to,
      limit: 1,
    });
    const minor = BigInt(closing.minor);
    return closing.side === 'Cr' ? -minor : minor;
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
