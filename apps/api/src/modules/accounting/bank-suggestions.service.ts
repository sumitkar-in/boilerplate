import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { wholeAccount } from './bank-access';
import { liveMatch } from './bank-match-sql';
import { suggestMatches } from './domain/bank-suggest';
import { DraftApprovalService } from './draft-approval.service';
import type { LineVoucherDto } from './dto/bank-reconciliation.dto';
import { acBankAccount } from './entities/bank-account';
import { acBankMatch, acBankStatementLine } from './entities/bank-statement';
import { acSettings, acVoucher, acVoucherLine } from './entities/voucher';
import { acVoucherType } from './entities/voucher-type';
import { assertNotBackdated } from './backdating-check';
import { PostingService, type PostResult } from './posting.service';

/** The most unmatched rows of either side looked at in one go, oldest first. */
const SCAN = 500;

/** Suggests matches, and books a statement line that is not in the books yet. Nothing is matched unasked. */
@Injectable()
export class BankSuggestionsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly posting: PostingService,
    private readonly approval: DraftApprovalService,
  ) {}

  async suggestions(tenant: TenantContext, bankAccountId: string) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const account = await wholeAccount(db, scope, bankAccountId);
      const [settings] = await db
        .select({ days: acSettings.bankMatchDays })
        .from(acSettings);
      const lines = await db
        .select()
        .from(acBankStatementLine)
        .where(
          and(
            eq(acBankStatementLine.bankAccountId, bankAccountId),
            sql`NOT EXISTS (SELECT 1 FROM ac_bank_matches m WHERE m.statement_line_id = ${acBankStatementLine.id} AND ${liveMatch})`,
          ),
        )
        .orderBy(asc(acBankStatementLine.lineDate))
        .limit(SCAN);
      const entries = await db
        .select({
          voucherId: acVoucherLine.voucherId,
          lineNo: acVoucherLine.lineNo,
          number: acVoucher.number,
          date: acVoucher.voucherDate,
          amount: sql<string>`(${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor})`,
        })
        .from(acVoucherLine)
        .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
        .where(
          and(
            eq(acVoucherLine.ledgerId, account.ledgerId),
            sql`NOT EXISTS (SELECT 1 FROM ac_bank_matches m WHERE m.voucher_id = ${acVoucherLine.voucherId}
              AND m.line_no = ${acVoucherLine.lineNo} AND ${liveMatch})`,
          ),
        )
        .orderBy(asc(acVoucher.voucherDate))
        .limit(SCAN);
      const byId = new Map(lines.map((l) => [l.id, l]));
      const found = suggestMatches(
        lines.map((l) => ({
          id: l.id,
          date: l.lineDate,
          amount: l.amountMinor,
        })),
        entries.map((e) => ({ ...e, amount: BigInt(e.amount) })),
        settings.days,
      );
      return {
        windowDays: settings.days,
        rows: found.map((s) => {
          const line = byId.get(s.lineId)!;
          return {
            lineId: s.lineId,
            lineDate: line.lineDate,
            description: line.description,
            amountMinor: line.amountMinor.toString(),
            sure: s.sure,
            entries: s.entries.map((e) => ({
              ...e,
              amount: e.amount.toString(),
            })),
          };
        }),
      };
    });
  }

  /** Lines of the same day, amount and reference; the bank may have sent a row twice. */
  async duplicates(tenant: TenantContext, bankAccountId: string) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await wholeAccount(db, scope, bankAccountId);
      const rows = await db
        .select({
          lineDate: acBankStatementLine.lineDate,
          amountMinor: sql<string>`${acBankStatementLine.amountMinor}::text`,
          reference: acBankStatementLine.reference,
          description: acBankStatementLine.description,
          count: sql<number>`count(*)::int`,
        })
        .from(acBankStatementLine)
        .where(eq(acBankStatementLine.bankAccountId, bankAccountId))
        .groupBy(
          acBankStatementLine.lineDate,
          acBankStatementLine.amountMinor,
          acBankStatementLine.reference,
          acBankStatementLine.description,
        )
        .having(sql`count(*) > 1`)
        .orderBy(asc(acBankStatementLine.lineDate))
        .limit(SCAN);
      return { rows };
    });
  }

  /** A receipt or payment for a statement line, posted and matched in one transaction. */
  async book(tenant: TenantContext, lineId: string, dto: LineVoucherDto) {
    const scope = await this.access.scope(tenant);
    const found = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [line] = await db
        .select()
        .from(acBankStatementLine)
        .where(eq(acBankStatementLine.id, lineId));
      if (!line) throw new BadRequestException('Statement line not found');
      const account = await wholeAccount(db, scope, line.bankAccountId);
      const [type] = await db
        .select({ id: acVoucherType.id })
        .from(acVoucherType)
        .where(
          and(
            eq(
              acVoucherType.kind,
              line.amountMinor > 0n ? 'receipt' : 'payment',
            ),
            eq(acVoucherType.isActive, true),
          ),
        )
        .orderBy(asc(acVoucherType.code))
        .limit(1);
      if (!type)
        throw new ConflictException('Install the default voucher types first');
      const [bank] = await db
        .select({ ledgerId: acBankAccount.ledgerId })
        .from(acBankAccount)
        .where(eq(acBankAccount.id, account.id));
      return { line, ledgerId: bank.ledgerId, typeId: type.id };
    });
    await this.approval.assertDirectPost(tenant, found.typeId);
    const { line } = found;
    const inward = line.amountMinor > 0n;
    const amount = inward ? line.amountMinor : -line.amountMinor;
    const bankLine = {
      ledgerId: found.ledgerId,
      side: inward ? ('debit' as const) : ('credit' as const),
      minor: amount,
    };
    const otherLine = {
      ledgerId: dto.ledgerId,
      side: inward ? ('credit' as const) : ('debit' as const),
      minor: amount,
    };
    const key = `bank-line:${line.id}:${dto.idempotencyKey}`;
    let posted: PostResult | undefined;
    const booked = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx
          .select({ id: acBankStatementLine.id })
          .from(acBankStatementLine)
          .where(eq(acBankStatementLine.id, lineId))
          .for('update');
        const matched = await tx.execute(
          sql`SELECT 1 FROM ac_bank_matches m WHERE m.statement_line_id = ${lineId} AND ${liveMatch}`,
        );
        if (matched.rows.length)
          throw new ConflictException('This statement line is already matched');
        await assertNotBackdated(tx, line.lineDate);
        const result = await this.posting.postWithin(tx, {
          voucherTypeId: found.typeId,
          voucherDate: line.lineDate,
          currency: line.currency,
          narration: dto.narration ?? line.description,
          reference: line.reference.slice(0, 64) || undefined,
          idempotencyKey: key,
          lines: inward ? [bankLine, otherLine] : [otherLine, bankLine],
          actorId: tenant.userId,
        });
        posted = result;
        const bankSide = result.lines.find(
          (l) => l.ledgerId === found.ledgerId,
        )!;
        await tx.insert(acBankMatch).values({
          statementLineId: lineId,
          voucherId: result.voucher.id,
          lineNo: bankSide.lineNo,
          batchKey: key,
          requestHash: '0'.repeat(64),
          createdBy: tenant.userId,
        });
        return { voucherId: result.voucher.id, number: result.voucher.number };
      }),
    );
    if (posted) await this.posting.auditPosted(tenant, posted);
    return booked;
  }
}
