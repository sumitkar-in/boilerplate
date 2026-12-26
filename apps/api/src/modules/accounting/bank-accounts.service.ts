import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  and,
  asc,
  count,
  eq,
  ilike,
  inArray,
  notExists,
  or,
  sql,
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { AuditLogService } from '../../core/common/audit-log.service';
import { assertFound } from '../../core/common/crud/crud.helpers';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService, BranchesService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  BANK_OPENING_SOURCE,
  BankRuleError,
  bankLedgerCode,
  bankOpeningLines,
} from './domain/bank-account';
import { OpeningRuleError, assertOpeningDate } from './domain/opening';
import type { BankOpeningDto } from './dto/bank-opening.dto';
import type { CreateBankAccountDto } from './dto/create-bank-account.dto';
import type { UpdateBankAccountDto } from './dto/update-bank-account.dto';
import {
  acBankAccount,
  acBankAccountBranch,
  acBankSettings,
} from './entities/bank-account';
import { acGroup } from './entities/group';
import { acLedger } from './entities/ledger';
import { acSettings, acVoucher, acVoucherLine } from './entities/voucher';
import { acVoucherType } from './entities/voucher-type';
import { PostingService } from './posting.service';
import { AccountingSettingsService } from './settings.service';
import { postResultToApi } from './vouchers.service';

type Account = typeof acBankAccount.$inferSelect;

const toApi = (a: Account, branchIds: string[]) => ({
  ...a,
  overdraftLimitMinor: a.overdraftLimitMinor.toString(),
  branchIds,
});

/** Bank accounts, their own ledgers, the branches that may use them and their opening balance. */
@Injectable()
export class BankAccountsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly posting: PostingService,
    private readonly settings: AccountingSettingsService,
    private readonly branches: BranchesService,
    private readonly access: BranchAccessService,
    private readonly audit: AuditLogService,
  ) {}

  findAll(tenant: TenantContext, q: ListQueryDto) {
    const limit = q.limit ?? 50;
    const offset = q.offset ?? 0;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const term = q.search ? `%${q.search.replace(/[\\%_]/g, '\\$&')}%` : null;
      const where = term
        ? or(
            ilike(acBankAccount.code, term),
            ilike(acBankAccount.name, term),
            ilike(acBankAccount.bankName, term),
          )
        : undefined;
      const rows = await db
        .select()
        .from(acBankAccount)
        .where(where)
        .orderBy(asc(acBankAccount.code))
        .limit(limit)
        .offset(offset);
      const [agg] = await db
        .select({ total: count() })
        .from(acBankAccount)
        .where(where);
      const allowed = await this.branchesOf(
        db,
        rows.map((r) => r.id),
      );
      return {
        rows: rows.map((r) => toApi(r, allowed.get(r.id) ?? [])),
        total: Number(agg.total),
        limit,
        offset,
      };
    });
  }

  findOne(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, (db) => this.read(db, id));
  }

  async create(tenant: TenantContext, dto: CreateBankAccountDto) {
    const account = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [settings] = await tx.select().from(acBankSettings);
        const [base] = await tx
          .select({ c: acSettings.baseCurrency })
          .from(acSettings);
        if (!settings)
          throw new ConflictException(
            'Install the default chart of accounts first: the group for bank ledgers is not set',
          );
        if (!base?.c)
          throw new ConflictException('Set the accounting base currency first');
        const [group] = await tx
          .select({ nature: acGroup.nature })
          .from(acGroup)
          .where(eq(acGroup.id, settings.groupId));
        const [ledger] = await tx
          .insert(acLedger)
          .values({
            name: dto.name.trim(),
            code: bankLedgerCode(settings.codeTemplate, dto.code),
            nature: group.nature,
            groupId: settings.groupId,
          })
          .returning({ id: acLedger.id });
        const [row] = await tx
          .insert(acBankAccount)
          .values({
            code: dto.code,
            name: dto.name.trim(),
            accountType: dto.accountType,
            bankName: dto.bankName.trim(),
            bankBranch: dto.bankBranch?.trim() || null,
            ifsc: dto.ifsc ?? null,
            accountLast4: dto.accountLast4,
            overdraftLimitMinor: BigInt(dto.overdraftLimitMinor ?? '0'),
            currency: base.c,
            ledgerId: ledger.id,
            isActive: dto.isActive ?? true,
          })
          .returning();
        await this.setBranches(tx, row.id, dto.branchIds ?? []);
        return toApi(row, dto.branchIds ?? []);
      }),
    );
    await this.log(tenant, 'created', account.id);
    return account;
  }

  async update(tenant: TenantContext, id: string, dto: UpdateBankAccountDto) {
    const account = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const { branchIds, overdraftLimitMinor, ...rest } = dto;
        const [row] = await tx
          .update(acBankAccount)
          .set({
            ...rest,
            ...(overdraftLimitMinor !== undefined && {
              overdraftLimitMinor: BigInt(overdraftLimitMinor),
            }),
            updatedAt: new Date(),
          })
          .where(eq(acBankAccount.id, id))
          .returning();
        assertFound(row, 'Bank account');
        if (dto.name) {
          await tx
            .update(acLedger)
            .set({ name: dto.name.trim(), updatedAt: new Date() })
            .where(eq(acLedger.id, row.ledgerId));
        }
        if (branchIds) await this.setBranches(tx, id, branchIds);
        return this.read(tx, id);
      }),
    );
    await this.log(tenant, 'updated', id);
    return account;
  }

  /** Only an account nothing was ever posted to; otherwise deactivate it. */
  async remove(tenant: TenantContext, id: string) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const account = await this.read(tx, id);
        const [used] = await tx
          .select({ n: count() })
          .from(acVoucherLine)
          .where(eq(acVoucherLine.ledgerId, account.ledgerId));
        if (Number(used.n) > 0)
          throw new ConflictException(
            'This account has entries: deactivate it instead',
          );
        await tx.delete(acBankAccount).where(eq(acBankAccount.id, id));
        await tx.delete(acLedger).where(eq(acLedger.id, account.ledgerId));
      }),
    );
    await this.log(tenant, 'deleted', id);
    return { ok: true };
  }

  /** The balance at the start of the books, posted as a dated journal through the one posting path. */
  async opening(tenant: TenantContext, id: string, dto: BankOpeningDto) {
    await this.access.assertCanPost(tenant, dto.branchId);
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        // Serialises two opening balances for one account.
        const [account] = await tx
          .select()
          .from(acBankAccount)
          .where(eq(acBankAccount.id, id))
          .for('update');
        assertFound(account, 'Bank account');
        const live = await tx
          .select({ key: acVoucher.idempotencyKey })
          .from(acVoucher)
          .where(
            and(
              eq(acVoucher.sourceType, BANK_OPENING_SOURCE),
              eq(acVoucher.sourceId, id),
              notExists(
                tx
                  .select({ one: sql`1` })
                  .from(sql`ac_vouchers r`)
                  .where(sql`r.reversal_of_id = ${acVoucher.id}`),
              ),
            ),
          );
        if (live.length && !live.some((v) => v.key === dto.idempotencyKey))
          throw new ConflictException(
            'This account already has an opening balance. Reverse that voucher to correct it',
          );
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
        if (!type)
          throw new ConflictException(
            'No active journal voucher type. Install the default voucher types first',
          );
        const openingLedgerId = await this.settings.systemLedgerId(
          tx,
          'opening_balance',
        );
        const [first] = await tx
          .select({ date: sql<string | null>`min(${acVoucher.voucherDate})` })
          .from(acVoucher)
          .innerJoin(acVoucherLine, eq(acVoucherLine.voucherId, acVoucher.id))
          .where(
            and(
              eq(acVoucherLine.ledgerId, account.ledgerId),
              sql`${acVoucher.sourceType} IS DISTINCT FROM ${BANK_OPENING_SOURCE}`,
              sql`${acVoucher.reversalOfId} IS NULL`,
            ),
          );
        try {
          assertOpeningDate(dto.date, first?.date ?? null);
          return await this.posting.postWithin(tx, {
            voucherTypeId: type.id,
            voucherDate: dto.date,
            currency: account.currency,
            narration: 'Opening balance',
            branchId: dto.branchId,
            source: { type: BANK_OPENING_SOURCE, id },
            idempotencyKey: dto.idempotencyKey,
            lines: bankOpeningLines({
              bankLedgerId: account.ledgerId,
              openingLedgerId,
              side: dto.side,
              minor: BigInt(dto.amountMinor),
            }),
            actorId: tenant.userId,
          });
        } catch (e) {
          if (e instanceof OpeningRuleError || e instanceof BankRuleError)
            throw new BadRequestException(e.message);
          throw e;
        }
      }),
    );
    if (!result.replayed) await this.log(tenant, 'opening-balance', id);
    return postResultToApi(result);
  }

  private async read(db: NodePgDatabase, id: string) {
    const [row] = await db
      .select()
      .from(acBankAccount)
      .where(eq(acBankAccount.id, id));
    assertFound(row, 'Bank account');
    return toApi(row, (await this.branchesOf(db, [id])).get(id) ?? []);
  }

  private async branchesOf(db: NodePgDatabase, ids: string[]) {
    const map = new Map<string, string[]>();
    if (!ids.length) return map;
    const rows = await db
      .select()
      .from(acBankAccountBranch)
      .where(inArray(acBankAccountBranch.bankAccountId, ids));
    for (const r of rows)
      map.set(r.bankAccountId, [
        ...(map.get(r.bankAccountId) ?? []),
        r.branchId,
      ]);
    return map;
  }

  private async setBranches(tx: NodePgDatabase, id: string, ids: string[]) {
    if (ids.length) await this.branches.assertUsable(tx, ids);
    await tx
      .delete(acBankAccountBranch)
      .where(eq(acBankAccountBranch.bankAccountId, id));
    if (ids.length)
      await tx
        .insert(acBankAccountBranch)
        .values(ids.map((branchId) => ({ bankAccountId: id, branchId })));
  }

  private log(tenant: TenantContext, verb: string, bankAccountId: string) {
    return this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: `accounting.bank-account.${verb}`,
      metadata: { bankAccountId },
    });
  }
}
