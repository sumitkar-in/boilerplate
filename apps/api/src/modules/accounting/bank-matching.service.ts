import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, asc, count, desc, eq, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { createHash } from 'node:crypto';
import { AuditLogService } from '../../core/common/audit-log.service';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { wholeAccount } from './bank-access';
import { liveMatch } from './bank-match-sql';
import type {
  CandidatesQueryDto,
  MatchDto,
  StatementLinesQueryDto,
  UnmatchDto,
} from './dto/bank-reconciliation.dto';
import { acBankMatch, acBankStatementLine } from './entities/bank-statement';
import { acVoucher, acVoucherLine } from './entities/voucher';

const hashOf = (...parts: string[]) =>
  createHash('sha256').update(parts.join('\u0000')).digest('hex');

const signed = sql<string>`(${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor})`;

/** Matching statement lines to voucher lines. Append-only: an undo adds reversal rows. */
@Injectable()
export class BankMatchingService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly audit: AuditLogService,
  ) {}

  /** Statement lines of an account with the voucher lines each is matched to. */
  async lines(tenant: TenantContext, q: StatementLinesQueryDto) {
    const scope = await this.access.scope(tenant);
    const limit = q.limit ?? 50;
    const offset = q.offset ?? 0;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await wholeAccount(db, scope, q.bankAccountId);
      const matched = sql`EXISTS (SELECT 1 FROM ac_bank_matches m WHERE m.statement_line_id = ${acBankStatementLine.id} AND ${liveMatch})`;
      const where: SQL[] = [
        eq(acBankStatementLine.bankAccountId, q.bankAccountId),
      ];
      if (q.status === 'matched') where.push(matched);
      if (q.status === 'unmatched') where.push(sql`NOT ${matched}`);
      const rows = await db
        .select()
        .from(acBankStatementLine)
        .where(and(...where))
        .orderBy(
          asc(acBankStatementLine.lineDate),
          asc(acBankStatementLine.statementId),
          asc(acBankStatementLine.lineNo),
        )
        .limit(limit)
        .offset(offset);
      const [agg] = await db
        .select({ total: count() })
        .from(acBankStatementLine)
        .where(and(...where));
      const found = await db.execute(
        sql`SELECT m.statement_line_id AS "lineId", m.voucher_id AS "voucherId", m.line_no AS "lineNo", v.number
            FROM ac_bank_matches m JOIN ac_vouchers v ON v.id = m.voucher_id
            WHERE ${liveMatch} AND m.statement_line_id IN (
              SELECT id FROM ac_bank_statement_lines WHERE bank_account_id = ${q.bankAccountId})`,
      );
      const matches = found.rows as Array<{
        lineId: string;
        voucherId: string;
        lineNo: number;
        number: string;
      }>;
      return {
        rows: rows.map((r) => ({
          ...r,
          amountMinor: r.amountMinor.toString(),
          matches: matches.filter((x) => x.lineId === r.id),
        })),
        total: Number(agg.total),
        limit,
        offset,
      };
    });
  }

  /** Unmatched entries of the account's ledger; those of the same amount and nearest date come first. */
  async candidates(tenant: TenantContext, q: CandidatesQueryDto) {
    const scope = await this.access.scope(tenant);
    const limit = q.limit ?? 50;
    const offset = q.offset ?? 0;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const account = await wholeAccount(db, scope, q.bankAccountId);
      const line = await this.line(db, q.statementLineId, q.bankAccountId);
      const where = and(
        eq(acVoucherLine.ledgerId, account.ledgerId),
        sql`NOT EXISTS (SELECT 1 FROM ac_bank_matches m WHERE m.voucher_id = ${acVoucherLine.voucherId}
              AND m.line_no = ${acVoucherLine.lineNo} AND ${liveMatch})`,
      );
      const rows = await db
        .select({
          voucherId: acVoucherLine.voucherId,
          lineNo: acVoucherLine.lineNo,
          number: acVoucher.number,
          voucherDate: acVoucher.voucherDate,
          narration: acVoucher.narration,
          amountMinor: signed,
        })
        .from(acVoucherLine)
        .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
        .where(where)
        .orderBy(
          desc(sql`${signed} = ${line.amountMinor}`),
          sql`abs(${acVoucher.voucherDate} - ${line.lineDate}::date)`,
          asc(acVoucher.id),
          asc(acVoucherLine.lineNo),
        )
        .limit(limit)
        .offset(offset);
      const [agg] = await db
        .select({ total: count() })
        .from(acVoucherLine)
        .where(where);
      return { rows, total: Number(agg.total), limit, offset };
    });
  }

  async match(tenant: TenantContext, lineId: string, dto: MatchDto) {
    const scope = await this.access.scope(tenant);
    const hash = hashOf(
      'match',
      lineId,
      ...dto.entries.map((e) => `${e.voucherId}:${e.lineNo}`).sort(),
    );
    const replayed = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        if (await this.replay(tx, dto.idempotencyKey, hash)) return true;
        const line = await this.lockLine(tx, lineId);
        await wholeAccount(tx, scope, line.bankAccountId);
        if ((await this.liveOf(tx, lineId)).length)
          throw new ConflictException('This statement line is already matched');
        await tx.insert(acBankMatch).values(
          dto.entries.map((e) => ({
            statementLineId: lineId,
            voucherId: e.voucherId,
            lineNo: e.lineNo,
            batchKey: dto.idempotencyKey,
            requestHash: hash,
            createdBy: tenant.userId,
          })),
        );
        // The deferred check at commit holds the total to the statement line's amount.
        return false;
      }),
    );
    if (!replayed) await this.log(tenant, 'matched', lineId);
    return { replayed };
  }

  async unmatch(tenant: TenantContext, lineId: string, dto: UnmatchDto) {
    const scope = await this.access.scope(tenant);
    const hash = hashOf('unmatch', lineId);
    const replayed = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        if (await this.replay(tx, dto.idempotencyKey, hash)) return true;
        const line = await this.lockLine(tx, lineId);
        await wholeAccount(tx, scope, line.bankAccountId);
        const live = await this.liveOf(tx, lineId);
        if (!live.length)
          throw new BadRequestException('This statement line is not matched');
        await tx.insert(acBankMatch).values(
          live.map((m) => ({
            statementLineId: lineId,
            voucherId: m.voucherId,
            lineNo: m.lineNo,
            batchKey: dto.idempotencyKey,
            requestHash: hash,
            reversalOfId: m.id,
            createdBy: tenant.userId,
          })),
        );
        return false;
      }),
    );
    if (!replayed) await this.log(tenant, 'unmatched', lineId);
    return { replayed };
  }

  private async replay(tx: NodePgDatabase, key: string, hash: string) {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':ac-match-key:' || ${key}))`,
    );
    const [row] = await tx
      .select({ hash: acBankMatch.requestHash })
      .from(acBankMatch)
      .where(eq(acBankMatch.batchKey, key))
      .limit(1);
    if (row && row.hash !== hash)
      throw new ConflictException(
        'This idempotency key was already used for a different request',
      );
    return Boolean(row);
  }

  private async line(db: NodePgDatabase, id: string, bankAccountId: string) {
    const [line] = await db
      .select()
      .from(acBankStatementLine)
      .where(
        and(
          eq(acBankStatementLine.id, id),
          eq(acBankStatementLine.bankAccountId, bankAccountId),
        ),
      );
    assertFound(line, 'Statement line');
    return line;
  }

  private async lockLine(tx: NodePgDatabase, id: string) {
    const [line] = await tx
      .select()
      .from(acBankStatementLine)
      .where(eq(acBankStatementLine.id, id))
      .for('update');
    assertFound(line, 'Statement line');
    return line;
  }

  private liveOf(tx: NodePgDatabase, lineId: string) {
    return tx
      .select()
      .from(acBankMatch)
      .where(
        and(
          eq(acBankMatch.statementLineId, lineId),
          sql`${acBankMatch.reversalOfId} IS NULL`,
          sql`NOT EXISTS (SELECT 1 FROM ac_bank_matches r WHERE r.reversal_of_id = ${acBankMatch.id})`,
        ),
      );
  }

  private log(tenant: TenantContext, verb: string, statementLineId: string) {
    return this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: `accounting.bank-line.${verb}`,
      metadata: { statementLineId },
    });
  }
}
