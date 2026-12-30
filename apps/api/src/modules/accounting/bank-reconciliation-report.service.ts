import { Injectable } from '@nestjs/common';
import { asc, eq, sql } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { wholeAccount } from './bank-access';
import { liveMatch } from './bank-match-sql';
import { BANK_OPENING_SOURCE } from './domain/bank-account';
import { reconcile } from './domain/reconciliation';
import type { ReconciliationReportQueryDto } from './dto/bank-reconciliation.dto';
import {
  acBankStatement,
  acBankStatementLine,
} from './entities/bank-statement';

type EntryRow = {
  voucherId: string;
  lineNo: number;
  number: string;
  voucherDate: string;
  amount: string;
  opening: boolean;
  matchedLineId: string | null;
};

/** The reconciliation of one bank account at a date. */
@Injectable()
export class BankReconciliationReportService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly clock: TenantClock,
  ) {}

  async report(tenant: TenantContext, q: ReconciliationReportQueryDto) {
    const scope = await this.access.scope(tenant);
    const asOf = q.asOf ?? (await this.clock.today(tenant));
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(
        async (tx) => {
          const account = await wholeAccount(tx, scope, q.bankAccountId);
          const statements = await tx
            .select()
            .from(acBankStatement)
            .where(eq(acBankStatement.bankAccountId, account.id))
            .orderBy(asc(acBankStatement.fromDate));
          const lines = await tx
            .select()
            .from(acBankStatementLine)
            .where(
              sql`${acBankStatementLine.bankAccountId} = ${account.id} AND ${acBankStatementLine.lineDate} <= ${asOf}`,
            )
            .orderBy(asc(acBankStatementLine.lineDate));
          const found = await tx.execute(
            sql`SELECT l.voucher_id AS "voucherId", l.line_no AS "lineNo", v.number,
                  v.voucher_date::text AS "voucherDate", (l.debit_minor - l.credit_minor)::text AS amount,
                  (v.source_type IS NOT DISTINCT FROM ${BANK_OPENING_SOURCE}
                    OR o.source_type IS NOT DISTINCT FROM ${BANK_OPENING_SOURCE}) AS opening,
                  s.id AS "matchedLineId"
                FROM ac_voucher_lines l
                JOIN ac_vouchers v ON v.id = l.voucher_id
                LEFT JOIN ac_vouchers o ON o.id = v.reversal_of_id
                LEFT JOIN ac_bank_matches m ON m.voucher_id = l.voucher_id AND m.line_no = l.line_no AND ${liveMatch}
                LEFT JOIN ac_bank_statement_lines s ON s.id = m.statement_line_id AND s.line_date <= ${asOf}
                WHERE l.ledger_id = ${account.ledgerId} AND v.voucher_date <= ${asOf}
                ORDER BY v.voucher_date, v.id, l.line_no`,
          );
          const rows = found.rows as EntryRow[];
          const entries = rows.map((r) => ({ ...r, amount: BigInt(r.amount) }));
          const result = reconcile(
            statements[0]?.openingMinor ?? 0n,
            lines.map((l) => ({ id: l.id, amount: l.amountMinor })),
            entries,
          );
          const uncleared = new Set(
            result.uncleared.map((e) => `${e.voucherId}:${e.lineNo}`),
          );
          const unbooked = new Map(
            result.unbooked.map((l) => [l.id, l.amount]),
          );
          return {
            currency: account.currency,
            asOf,
            hasStatement: statements.length > 0,
            statementThrough: statements.at(-1)?.toDate ?? null,
            statementMinor: result.statement.toString(),
            bookMinor: result.book.toString(),
            unclearedMinor: result.unclearedTotal.toString(),
            unbookedMinor: result.unbookedTotal.toString(),
            differenceMinor: result.difference.toString(),
            overLimit:
              account.overdraftLimitMinor > 0n &&
              result.book < -account.overdraftLimitMinor,
            uncleared: rows
              .filter((r) => uncleared.has(`${r.voucherId}:${r.lineNo}`))
              .map((r) => ({
                voucherId: r.voucherId,
                lineNo: r.lineNo,
                number: r.number,
                voucherDate: r.voucherDate,
                amountMinor: r.amount,
              })),
            unbooked: lines
              .filter((l) => unbooked.has(l.id))
              .map((l) => ({
                id: l.id,
                lineDate: l.lineDate,
                description: l.description,
                amountMinor: unbooked.get(l.id)!.toString(),
              })),
          };
        },
        { isolationLevel: 'repeatable read', accessMode: 'read only' },
      ),
    );
  }
}
