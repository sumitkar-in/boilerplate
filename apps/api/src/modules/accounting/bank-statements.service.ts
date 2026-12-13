import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { count, desc, eq, inArray } from 'drizzle-orm';
import { AuditLogService } from '../../core/common/audit-log.service';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { parseCsv } from '../../core/common/csv';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { wholeAccount } from './bank-access';
import {
  StatementRuleError,
  checkStatement,
  parseStatement,
} from './domain/bank-statement';
import type { StatementsQueryDto } from './dto/bank-reconciliation.dto';
import { acBankAccount } from './entities/bank-account';
import {
  acBankMatch,
  acBankStatement,
  acBankStatementLine,
} from './entities/bank-statement';
import { ACCOUNTING_CSV_LIMITS } from './jobs/accounting-csv.types';

/** Lines are inserted in chunks so one statement cannot exceed the driver's parameter limit. */
const INSERT_CHUNK = 500;

export interface StatementImport {
  bankAccountId: string;
  openingBalanceMinor: string;
  closingBalanceMinor: string;
  csv: string;
}

const toApi = (s: typeof acBankStatement.$inferSelect) => ({
  ...s,
  openingMinor: s.openingMinor.toString(),
  closingMinor: s.closingMinor.toString(),
});

/** Imported bank statements. The import itself runs in the worker. */
@Injectable()
export class BankStatementsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly audit: AuditLogService,
  ) {}

  /** Refuses before anything is queued, while the user's branch limits are known. */
  async assertMayImport(tenant: TenantContext, bankAccountId: string) {
    const scope = await this.access.scope(tenant);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      wholeAccount(db, scope, bankAccountId),
    );
  }

  async import(
    tenant: Pick<TenantContext, 'tenantId' | 'schemaName' | 'userId'>,
    input: StatementImport,
  ) {
    const opening = BigInt(input.openingBalanceMinor);
    const closing = BigInt(input.closingBalanceMinor);
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        // Serialises two imports for one account, so the overlap check cannot race.
        const [account] = await tx
          .select()
          .from(acBankAccount)
          .where(eq(acBankAccount.id, input.bankAccountId))
          .for('update');
        assertFound(account, 'Bank account');
        const [last] = await tx
          .select()
          .from(acBankStatement)
          .where(eq(acBankStatement.bankAccountId, account.id))
          .orderBy(desc(acBankStatement.toDate))
          .limit(1);
        try {
          const rows = parseStatement(
            parseCsv(input.csv),
            account.currency,
            ACCOUNTING_CSV_LIMITS.maxImportRows,
          );
          const period = checkStatement(
            rows,
            opening,
            closing,
            last ? { toDate: last.toDate, closing: last.closingMinor } : null,
          );
          const [statement] = await tx
            .insert(acBankStatement)
            .values({
              bankAccountId: account.id,
              ...period,
              openingMinor: opening,
              closingMinor: closing,
              currency: account.currency,
              createdBy: tenant.userId,
            })
            .returning();
          for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
            await tx.insert(acBankStatementLine).values(
              rows.slice(i, i + INSERT_CHUNK).map((r, at) => ({
                statementId: statement.id,
                bankAccountId: account.id,
                lineNo: i + at + 1,
                lineDate: r.date,
                description: r.description,
                reference: r.reference,
                amountMinor: r.amount,
                currency: account.currency,
              })),
            );
          }
          return { statementId: statement.id, lines: rows.length };
        } catch (e) {
          if (e instanceof StatementRuleError)
            throw new BadRequestException(e.message);
          throw e;
        }
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.bank-statement.imported',
      metadata: { statementId: result.statementId, lines: result.lines },
    });
    return result;
  }

  async list(tenant: TenantContext, q: StatementsQueryDto) {
    const scope = await this.access.scope(tenant);
    const limit = q.limit ?? 50;
    const offset = q.offset ?? 0;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await wholeAccount(db, scope, q.bankAccountId);
      const where = eq(acBankStatement.bankAccountId, q.bankAccountId);
      const rows = await db
        .select()
        .from(acBankStatement)
        .where(where)
        .orderBy(desc(acBankStatement.toDate))
        .limit(limit)
        .offset(offset);
      const [agg] = await db
        .select({ total: count() })
        .from(acBankStatement)
        .where(where);
      return {
        rows: rows.map(toApi),
        total: Number(agg.total),
        limit,
        offset,
      };
    });
  }

  /** Only the latest statement of an account, and only if nothing in it was ever matched. */
  async remove(tenant: TenantContext, id: string) {
    const scope = await this.access.scope(tenant);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [statement] = await tx
          .select()
          .from(acBankStatement)
          .where(eq(acBankStatement.id, id));
        assertFound(statement, 'Statement');
        await wholeAccount(tx, scope, statement.bankAccountId);
        const [last] = await tx
          .select({ id: acBankStatement.id })
          .from(acBankStatement)
          .where(eq(acBankStatement.bankAccountId, statement.bankAccountId))
          .orderBy(desc(acBankStatement.toDate))
          .limit(1);
        if (last.id !== id)
          throw new ConflictException(
            'Only the latest statement can be deleted',
          );
        const [used] = await tx
          .select({ n: count() })
          .from(acBankMatch)
          .where(
            inArray(
              acBankMatch.statementLineId,
              tx
                .select({ id: acBankStatementLine.id })
                .from(acBankStatementLine)
                .where(eq(acBankStatementLine.statementId, id)),
            ),
          );
        if (Number(used.n) > 0)
          throw new ConflictException(
            'This statement has been matched, so it stays on record',
          );
        await tx.delete(acBankStatement).where(eq(acBankStatement.id, id));
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.bank-statement.deleted',
      metadata: { statementId: id },
    });
    return { ok: true };
  }
}
