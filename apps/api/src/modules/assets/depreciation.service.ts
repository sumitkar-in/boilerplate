import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ACCOUNTING_FEATURE_KEY,
  assetsPermission,
  DEPRECIATION_RUN_SUBJECT,
} from '@boilerplate/contracts';
import { createHash, randomUUID } from 'node:crypto';
import { ApprovalsService } from '../../core/approvals';
import {
  max,
  and,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  sql,
} from 'drizzle-orm';
import { currency } from '../../core/money';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingSettingsService, PostingService } from '../accounting';
import { AssetsSettingsService } from './assets-settings.service';
import { depreciationFor } from './domain/depreciation';
import type { RunDepreciationDto } from './dto/assets-actions.dto';
import {
  assetsAsset,
  assetsDepreciation,
  assetsEvent,
  assetsRun,
  assetsRunRequest,
  assetsRunReversal,
} from './entities/asset';
import { assetsCategory } from './entities/category';

/** A run's amounts per branch, currency and ledger pair, so each branch gets one balanced journal. */
type Group = {
  branchId: string | null;
  currency: string;
  lines: Map<string, { expense: string; accumulated: string; minor: bigint }>;
};

const notReversed = sql`NOT EXISTS (SELECT 1 FROM assets_run_reversals rr WHERE rr.run_id = ${assetsRun.id})`;

const REQUESTS_SHOWN = 20;

const fingerprint = (shown: unknown) =>
  createHash('sha256').update(JSON.stringify(shown)).digest('hex');

class Previewed extends Error {
  constructor(
    readonly result: {
      totalMinor: string;
      lines: Array<{
        assetNo: string;
        name: string;
        amountMinor: string;
        bookValueAfterMinor: string;
      }>;
    },
  ) {
    super('preview');
  }
}

@Injectable()
export class DepreciationService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly posting: PostingService,
    private readonly accounting: AccountingSettingsService,
    private readonly access: BranchAccessService,
    private readonly settings: AssetsSettingsService,
    private readonly approvals: ApprovalsService,
  ) {}

  /**
   * Depreciates every active asset through `periodEnd` and posts one journal per branch (Dr expense, Cr accumulated
   * depreciation) dated that day, so period locks apply. Runs only go forward: the period end must be after the last run.
   * Everything happens in one transaction, so a refusal (locked period, unmapped ledger) leaves nothing behind.
   */
  async run(tenant: TenantContext, dto: RunDepreciationDto) {
    const { depreciationApproval } = await this.settings.get(tenant);
    if (depreciationApproval)
      throw new ConflictException(
        'Depreciation needs approval here: send the run for approval',
      );
    return this.execute(tenant, dto, false);
  }

  /** Sends what the run would book to a second person. */
  async request(tenant: TenantContext, dto: RunDepreciationDto) {
    const shown = await this.preview(tenant, dto);
    if (!shown.lines.length)
      throw new ConflictException('There is nothing to depreciate');
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const id = randomUUID();
        const approval = await this.approvals.submit(tx, tenant, {
          subject: DEPRECIATION_RUN_SUBJECT,
          subjectId: id,
          title: `Depreciation through ${dto.periodEnd}`,
          overridePermission: assetsPermission('depreciation', 'run'),
        });
        await tx.insert(assetsRunRequest).values({
          id,
          periodEnd: dto.periodEnd,
          fingerprint: fingerprint(shown),
          approvalRequestId: approval.id,
          createdBy: tenant.userId,
        });
        return { id, approvalRequestId: approval.id };
      }),
    );
  }

  /** Requests not yet posted, with where their approval stands. */
  async requests(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .select()
        .from(assetsRunRequest)
        .where(isNull(assetsRunRequest.runId))
        .orderBy(desc(assetsRunRequest.createdAt))
        .limit(REQUESTS_SHOWN);
      const out: Array<{ id: string; periodEnd: string; status?: string }> = [];
      for (const r of rows) {
        const { status } = await this.approvals.summary(
          db,
          r.approvalRequestId,
        );
        out.push({ id: r.id, periodEnd: r.periodEnd, status });
      }
      return out;
    });
  }

  /** Posts an approved request, once, and only if it still books what was approved. */
  async post(tenant: TenantContext, id: string) {
    const request = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select()
        .from(assetsRunRequest)
        .where(eq(assetsRunRequest.id, id));
      if (!row) throw new NotFoundException('Request not found');
      const { status } = await this.approvals.summary(
        db,
        row.approvalRequestId,
      );
      if (status !== 'approved')
        throw new ConflictException('This run has not been approved');
      return row;
    });
    if (request.runId)
      throw new ConflictException('This run was already posted');
    const dto = {
      periodEnd: request.periodEnd,
      idempotencyKey: `request-${id}`,
    };
    if (fingerprint(await this.preview(tenant, dto)) !== request.fingerprint)
      throw new ConflictException(
        'The assets changed since approval: send the run again',
      );
    const done = await this.execute(tenant, dto, false);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(assetsRunRequest)
        .set({ runId: done.run!.id })
        .where(eq(assetsRunRequest.id, id)),
    );
    return done;
  }

  /** What has been booked against one asset, oldest first. */
  async schedule(tenant: TenantContext, assetId: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ line: assetsDepreciation })
        .from(assetsDepreciation)
        .innerJoin(assetsRun, eq(assetsRun.id, assetsDepreciation.runId))
        .where(and(eq(assetsDepreciation.assetId, assetId), notReversed))
        .orderBy(assetsDepreciation.toDate),
    );
    return rows.map(({ line }) => ({
      fromDate: line.fromDate,
      toDate: line.toDate,
      amountMinor: line.amountMinor.toString(),
      bookValueAfterMinor: line.bookValueAfterMinor.toString(),
    }));
  }

  /** The run itself, rolled back: what it would book, asset by asset. */
  async preview(tenant: TenantContext, dto: RunDepreciationDto) {
    try {
      await this.execute(tenant, dto, true);
    } catch (e) {
      if (e instanceof Previewed) return e.result;
      throw e;
    }
    return { totalMinor: '0', lines: [] };
  }

  private async execute(
    tenant: TenantContext,
    dto: RunDepreciationDto,
    preview: boolean,
  ) {
    if (!tenant.enabledFeatures.has(ACCOUNTING_FEATURE_KEY))
      throw new ConflictException(
        'Depreciation posts to Accounting: turn it on first',
      );
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':assets-run'))`,
        );
        const [last] = await tx
          .select({ periodEnd: assetsRun.periodEnd })
          .from(assetsRun)
          .where(notReversed)
          .orderBy(desc(assetsRun.periodEnd))
          .limit(1);
        if (last && dto.periodEnd <= last.periodEnd)
          throw new ConflictException(
            `A run through ${last.periodEnd} already exists: choose a later period end`,
          );
        const { roundingMode } = await this.settings.read(tx);
        const yearStartMonth = await this.accounting.fiscalYearStartMonth(tx);
        const rows = await tx
          .select({ asset: assetsAsset, category: assetsCategory })
          .from(assetsAsset)
          .innerJoin(
            assetsCategory,
            eq(assetsCategory.id, assetsAsset.categoryId),
          )
          .where(
            and(
              eq(assetsAsset.status, 'active'),
              lte(assetsAsset.startDate, dto.periodEnd),
            ),
          );

        const groups = new Map<string, Group>();
        const lineRows: Array<
          typeof assetsDepreciation.$inferInsert & { _g: string }
        > = [];
        const updates: Array<{ id: string; amount: bigint }> = [];
        for (const { asset, category } of rows) {
          const amount = depreciationFor(
            {
              method: asset.method as 'slm' | 'wdv',
              costMinor: asset.costMinor,
              salvageMinor: asset.salvageMinor,
              startDate: asset.startDate!,
              lifeMonths: asset.lifeMonths,
              rateBp: asset.rateBp,
              depreciatedMinor: asset.depreciatedMinor,
              depreciatedThrough: asset.depreciatedThrough,
              rebasedFrom: asset.rebasedFrom,
              rebasedMinor: asset.rebasedMinor,
              yearStartMonth,
              currency: currency(asset.currency),
            },
            dto.periodEnd,
            roundingMode,
          );
          if (amount === 0n) continue;
          if (!category.expenseLedgerId || !category.accumulatedLedgerId)
            throw new ConflictException(
              `Category ${category.code} has no depreciation ledgers: set them first`,
            );
          await this.access.assertCanPost(tenant, asset.branchId);
          const gKey = `${asset.branchId ?? '-'}|${asset.currency}`;
          const g: Group = groups.get(gKey) ?? {
            branchId: asset.branchId,
            currency: asset.currency,
            lines: new Map(),
          };
          const lKey = `${category.expenseLedgerId}|${category.accumulatedLedgerId}`;
          const l = g.lines.get(lKey) ?? {
            expense: category.expenseLedgerId,
            accumulated: category.accumulatedLedgerId,
            minor: 0n,
          };
          l.minor += amount;
          g.lines.set(lKey, l);
          groups.set(gKey, g);
          lineRows.push({
            _g: gKey,
            runId: '',
            assetId: asset.id,
            fromDate: asset.depreciatedThrough ?? asset.startDate!,
            toDate: dto.periodEnd,
            amountMinor: amount,
            bookValueAfterMinor:
              asset.costMinor - asset.depreciatedMinor - amount,
            voucherId: '',
          });
          updates.push({ id: asset.id, amount });
        }
        if (updates.length === 0)
          return { run: null, totalMinor: '0', assets: 0 };

        const voucherTypeId = await this.accounting.journalVoucherTypeId(tx);
        const vouchers = new Map<string, string>();
        for (const [gKey, g] of groups) {
          const result = await this.posting.postWithin(tx, {
            voucherTypeId,
            voucherDate: dto.periodEnd,
            currency: g.currency,
            narration: `Depreciation through ${dto.periodEnd}`,
            branchId: g.branchId ?? undefined,
            source: { type: 'assets.depreciation', id: dto.periodEnd },
            idempotencyKey: `assets-run:${dto.idempotencyKey}:${gKey}`,
            actorId: tenant.userId,
            lines: [...g.lines.values()].flatMap((l) => [
              { ledgerId: l.expense, side: 'debit' as const, minor: l.minor },
              {
                ledgerId: l.accumulated,
                side: 'credit' as const,
                minor: l.minor,
              },
            ]),
          });
          // A key used before would hand back that old voucher and book nothing now.
          if (result.replayed)
            throw new ConflictException(
              'This run was already posted once: start a new one',
            );
          vouchers.set(gKey, result.voucher.id);
        }
        const total = updates.reduce((s, u) => s + u.amount, 0n);
        const [run] = await tx
          .insert(assetsRun)
          .values({
            periodEnd: dto.periodEnd,
            totalMinor: total,
            createdBy: tenant.userId,
          })
          .returning();
        await tx.insert(assetsDepreciation).values(
          lineRows.map(({ _g, ...r }) => ({
            ...r,
            runId: run.id,
            voucherId: vouchers.get(_g)!,
          })),
        );
        if (preview)
          throw new Previewed({
            totalMinor: total.toString(),
            lines: [...lineRows]
              .sort((a, b) => a.assetId.localeCompare(b.assetId))
              .map((r) => {
                const { asset } = rows.find((x) => x.asset.id === r.assetId)!;
                return {
                  assetNo: asset.assetNo,
                  name: asset.name,
                  amountMinor: r.amountMinor.toString(),
                  bookValueAfterMinor: r.bookValueAfterMinor.toString(),
                };
              }),
          });
        for (const u of updates) {
          await tx
            .update(assetsAsset)
            .set({
              depreciatedMinor: sql`${assetsAsset.depreciatedMinor} + ${u.amount}`,
              depreciatedThrough: dto.periodEnd,
              updatedAt: new Date(),
            })
            .where(eq(assetsAsset.id, u.id));
        }
        return {
          run: { id: run.id, periodEnd: run.periodEnd },
          totalMinor: total.toString(),
          assets: updates.length,
        };
      }),
    );
  }

  async runs(tenant: TenantContext) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          run: assetsRun,
          reversedAt: assetsRunReversal.createdAt,
        })
        .from(assetsRun)
        .leftJoin(assetsRunReversal, eq(assetsRunReversal.runId, assetsRun.id))
        .orderBy(desc(assetsRun.periodEnd), desc(assetsRun.createdAt)),
    );
    return rows.map(({ run, reversedAt }) => ({
      ...run,
      totalMinor: run.totalMinor.toString(),
      reversedAt,
    }));
  }

  /** Undoes the latest run: its journals are reversed and its assets go back to where they were (ADR 0140). */
  async reverse(tenant: TenantContext, runId: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':assets-run'))`,
        );
        const [last] = await tx
          .select()
          .from(assetsRun)
          .where(notReversed)
          .orderBy(desc(assetsRun.periodEnd))
          .limit(1);
        if (last?.id !== runId)
          throw new ConflictException('Only the latest run can be reversed');
        const booked = await tx
          .select({ line: assetsDepreciation, asset: assetsAsset })
          .from(assetsDepreciation)
          .innerJoin(
            assetsAsset,
            eq(assetsAsset.id, assetsDepreciation.assetId),
          )
          .where(eq(assetsDepreciation.runId, runId));
        const gone = booked.find((b) => b.asset.status !== 'active');
        if (gone)
          throw new ConflictException(
            `${gone.asset.assetNo} was disposed of since: the run stays`,
          );
        const [impaired] = await tx
          .select({ assetId: assetsEvent.assetId })
          .from(assetsEvent)
          .where(
            and(
              eq(assetsEvent.kind, 'impairment'),
              gte(assetsEvent.eventDate, last.periodEnd),
              inArray(
                assetsEvent.assetId,
                booked.map((b) => b.asset.id),
              ),
            ),
          )
          .limit(1);
        if (impaired)
          throw new ConflictException(
            'An asset in this run was impaired since: the run stays',
          );
        for (const { asset } of booked)
          await this.access.assertCanPost(tenant, asset.branchId);
        for (const voucherId of new Set(booked.map((b) => b.line.voucherId)))
          await this.posting.reverseWithin(tx, voucherId, {
            voucherDate: last.periodEnd,
            narration: `Reversal of depreciation through ${last.periodEnd}`,
            idempotencyKey: `assets-run-reversal:${runId}:${voucherId}`,
            actorId: tenant.userId,
          });
        await tx
          .insert(assetsRunReversal)
          .values({ runId, createdBy: tenant.userId });
        for (const { line } of booked) {
          const [before] = await tx
            .select({ through: max(assetsDepreciation.toDate) })
            .from(assetsDepreciation)
            .innerJoin(assetsRun, eq(assetsRun.id, assetsDepreciation.runId))
            .where(
              and(eq(assetsDepreciation.assetId, line.assetId), notReversed),
            );
          await tx
            .update(assetsAsset)
            .set({
              depreciatedMinor: sql`${assetsAsset.depreciatedMinor} - ${line.amountMinor}`,
              depreciatedThrough: before.through,
              updatedAt: new Date(),
            })
            .where(eq(assetsAsset.id, line.assetId));
        }
        return { reversed: runId };
      }),
    );
  }

  /** The depreciation lines of one run, for the schedule. */
  async lines(tenant: TenantContext, runId: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          line: assetsDepreciation,
          assetNo: assetsAsset.assetNo,
          name: assetsAsset.name,
        })
        .from(assetsDepreciation)
        .innerJoin(assetsAsset, eq(assetsAsset.id, assetsDepreciation.assetId))
        .where(eq(assetsDepreciation.runId, runId))
        .orderBy(assetsAsset.assetNo),
    );
    return rows.map((r) => ({
      assetNo: r.assetNo,
      name: r.name,
      fromDate: r.line.fromDate,
      toDate: r.line.toDate,
      amountMinor: r.line.amountMinor.toString(),
      bookValueAfterMinor: r.line.bookValueAfterMinor.toString(),
      voucherId: r.line.voucherId,
    }));
  }

  /** One run with its lines and currency, for printing the schedule. */
  async printRun(tenant: TenantContext, id: string) {
    const [run] = (await this.runs(tenant)).filter((r) => r.id === id);
    if (!run) throw new NotFoundException('Depreciation run not found');
    const { baseCurrency } = await this.accounting.get(tenant);
    return {
      currency: baseCurrency ?? '',
      periodEnd: run.periodEnd,
      totalMinor: run.totalMinor,
      lines: await this.lines(tenant, id),
    };
  }
}
