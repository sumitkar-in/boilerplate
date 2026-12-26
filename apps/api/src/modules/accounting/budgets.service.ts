import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { AuditLogService } from '../../core/common/audit-log.service';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { variance } from './domain/budget';
import type { BudgetDto, BudgetLineDto } from './dto/budget.dto';
import { acBudget, acBudgetLine, type BudgetStatus } from './entities/budget';
import { acLedger } from './entities/ledger';
import { acSettings } from './entities/voucher';
import { ReportsService } from './reports.service';

type Budget = typeof acBudget.$inferSelect;

/** Budgets: edited as drafts, approved by someone else, changed only by a new version. */
@Injectable()
export class BudgetsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly reports: ReportsService,
    private readonly audit: AuditLogService,
  ) {}

  findAll(tenant: TenantContext, query: ListQueryDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, acBudget, query, {
        fields: {
          name: acBudget.name,
          status: acBudget.status,
          fiscalYearStart: acBudget.fiscalYearStart,
          createdAt: acBudget.createdAt,
        },
        searchFields: ['name'],
        defaultSort: { field: 'createdAt', direction: 'desc' },
      }),
    );
  }

  async findOne(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => ({
      ...(await this.one(db, id)),
      isMine: (await this.one(db, id)).createdBy === tenant.userId,
      lines: (await this.lines(db, id)).map((l) => ({
        ...l,
        amountMinor: l.amountMinor.toString(),
      })),
    }));
  }

  create(tenant: TenantContext, dto: BudgetDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [row] = await tx
          .insert(acBudget)
          .values({
            name: dto.name,
            fiscalYearStart: dto.fiscalYearStart,
            alertPercent: dto.alertPercent,
            createdBy: tenant.userId,
          })
          .returning();
        await this.write(tx, row.id, dto.lines);
        return row;
      }),
    );
  }

  update(tenant: TenantContext, id: string, dto: BudgetDto) {
    return this.locked(tenant, id, 'draft', async (tx, budget) => {
      this.assertCreator(tenant, budget);
      const [row] = await tx
        .update(acBudget)
        .set({
          name: dto.name,
          fiscalYearStart: dto.fiscalYearStart,
          alertPercent: dto.alertPercent,
        })
        .where(eq(acBudget.id, id))
        .returning();
      await tx.delete(acBudgetLine).where(eq(acBudgetLine.budgetId, id));
      await this.write(tx, id, dto.lines);
      return row;
    });
  }

  submit(tenant: TenantContext, id: string) {
    return this.locked(tenant, id, 'draft', (tx, budget) => {
      this.assertCreator(tenant, budget);
      return this.move(tx, id, { status: 'submitted' });
    });
  }

  /** Sends a budget back to its author. */
  reject(tenant: TenantContext, id: string) {
    return this.locked(tenant, id, 'submitted', (tx) =>
      this.move(tx, id, { status: 'draft' }),
    );
  }

  /** The new version takes over from the one it replaces. */
  async approve(tenant: TenantContext, id: string) {
    const row = await this.locked(tenant, id, 'submitted', async (tx, b) => {
      if (b.createdBy === tenant.userId)
        throw new ForbiddenException(
          'Someone else must approve a budget you wrote',
        );
      await tx
        .update(acBudget)
        .set({ status: 'superseded' })
        .where(
          and(
            eq(acBudget.name, b.name),
            eq(acBudget.fiscalYearStart, b.fiscalYearStart),
            eq(acBudget.status, 'approved'),
            ne(acBudget.id, id),
          ),
        );
      return this.move(tx, id, {
        status: 'approved',
        approvedBy: tenant.userId,
      });
    });
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.budget.approved',
      metadata: { budgetId: id, version: row.version },
    });
    return row;
  }

  revise(tenant: TenantContext, id: string) {
    return this.locked(tenant, id, 'approved', async (tx, b) => {
      const [row] = await tx
        .insert(acBudget)
        .values({
          name: b.name,
          fiscalYearStart: b.fiscalYearStart,
          alertPercent: b.alertPercent,
          version: b.version + 1,
          createdBy: tenant.userId,
        })
        .returning();
      const lines = await this.lines(tx, id);
      await tx.insert(acBudgetLine).values(
        lines.map(({ id: _old, alertedAt: _sent, ...line }) => ({
          ...line,
          budgetId: row.id,
        })),
      );
      return row;
    });
  }

  /** Each line against what its ledger moved in its period, read from the ledger report itself. */
  async variance(tenant: TenantContext, id: string) {
    const { budget, lines, ledgers } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => {
        const budget = await this.one(db, id);
        const lines = await this.lines(db, id);
        const ledgers = await db
          .select()
          .from(acLedger)
          .where(
            inArray(
              acLedger.id,
              lines.map((l) => l.ledgerId),
            ),
          );
        return { budget, lines, ledgers };
      },
    );
    // One grouped read per distinct period and dimension, not one per line.
    const reads = new Map<string, Promise<Map<string, bigint>>>();
    const movement = (line: (typeof lines)[number]) => {
      const bounds = {
        from: line.periodStart,
        to: line.periodEnd,
        branchId: line.branchId ?? undefined,
        costCentreId: line.costCentreId ?? undefined,
      };
      const key = JSON.stringify(bounds);
      let read = reads.get(key);
      if (!read) {
        read = this.reports
          .statementData(tenant, { ...bounds, excludeClosing: true })
          .then((d) => new Map(d.ledgers.map((l) => [l.id, l.net])));
        reads.set(key, read);
      }
      return read;
    };
    const rows: Array<Record<string, unknown>> = [];
    for (const line of lines) {
      const ledger = ledgers.find((l) => l.id === line.ledgerId)!;
      const net = (await movement(line)).get(ledger.id) ?? 0n;
      const actual = ledger.nature === 'income' ? -net : net;
      const result = variance(
        line.amountMinor,
        actual,
        budget.alertPercent,
        ledger.nature !== 'income',
      );
      rows.push({
        lineId: line.id,
        ledgerId: ledger.id,
        ledgerName: ledger.name,
        periodStart: line.periodStart,
        periodEnd: line.periodEnd,
        costCentreId: line.costCentreId,
        branchId: line.branchId,
        budgetMinor: line.amountMinor.toString(),
        actualMinor: actual.toString(),
        ...result,
        varianceMinor: result.varianceMinor.toString(),
      });
    }
    return { budgetId: id, rows };
  }

  private async write(
    tx: NodePgDatabase,
    budgetId: string,
    lines: BudgetLineDto[],
  ) {
    if (lines.some((l) => l.periodEnd < l.periodStart))
      throw new BadRequestException('A period ends before it starts');
    const wanted = [...new Set(lines.map((l) => l.ledgerId))];
    const found = await tx
      .select({ id: acLedger.id })
      .from(acLedger)
      .where(inArray(acLedger.id, wanted));
    if (found.length !== wanted.length)
      throw new BadRequestException('Unknown ledger');
    const [settings] = await tx
      .select({ currency: acSettings.baseCurrency })
      .from(acSettings);
    if (!settings?.currency)
      throw new ConflictException('Set the base currency first');
    await tx.insert(acBudgetLine).values(
      lines.map((l) => ({
        ...l,
        currency: settings.currency!,
        budgetId,
        amountMinor: BigInt(l.amountMinor),
      })),
    );
  }

  private async one(db: NodePgDatabase, id: string) {
    const [row] = await db.select().from(acBudget).where(eq(acBudget.id, id));
    return assertFound(row, 'Budget');
  }

  private lines(db: NodePgDatabase, budgetId: string) {
    return db
      .select()
      .from(acBudgetLine)
      .where(eq(acBudgetLine.budgetId, budgetId))
      .orderBy(asc(acBudgetLine.periodStart), asc(acBudgetLine.id));
  }

  private assertCreator(tenant: TenantContext, budget: Budget) {
    if (budget.createdBy !== tenant.userId)
      throw new ForbiddenException('Only its author changes a budget');
  }

  private async move(
    tx: NodePgDatabase,
    id: string,
    set: { status: BudgetStatus; approvedBy?: string },
  ) {
    const [row] = await tx
      .update(acBudget)
      .set(set)
      .where(eq(acBudget.id, id))
      .returning();
    return row;
  }

  private locked<T>(
    tenant: TenantContext,
    id: string,
    status: BudgetStatus,
    run: (tx: NodePgDatabase, budget: Budget) => Promise<T>,
  ): Promise<T> {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(acBudget)
          .where(eq(acBudget.id, id))
          .for('update');
        const budget = assertFound(row, 'Budget');
        if (budget.status !== status)
          throw new ConflictException(`The budget is not ${status}`);
        return run(tx, budget);
      }),
    );
  }
}
