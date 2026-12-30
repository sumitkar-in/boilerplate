import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { AuditLogService } from '../../core/common/audit-log.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { CompanyProfileService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { noTax, setOff, type Heads } from './domain/gst-setoff';
import type {
  GstFilingDto,
  GstPeriodDto,
  GstSettleDto,
} from './dto/gst-settlement.dto';
import {
  acGstFiling,
  acGstSettlement,
  type HeadAmounts,
} from './entities/gst-settlement';
import { acLedger } from './entities/ledger';
import { acVoucherDraft } from './entities/voucher-draft';
import { acVoucherType } from './entities/voucher-type';
import { GstReturnsService } from './gst-returns.service';
import { Gstr2bService } from './gstr2b.service';
import {
  GST_RETURN_RULES,
  type GstReturnData,
  type TaxHead,
} from './rules/returns/gstr';
import { GST_SETOFF_RULES, type SetOffData } from './rules/returns/setoff';
import { VoucherDraftsService } from './voucher-drafts.service';

const HEADS: TaxHead[] = ['igst', 'cgst', 'sgst', 'cess'];
type Ledgers = Partial<Record<TaxHead, string>>;
type Movements = Awaited<
  ReturnType<GstReturnsService['taxMovements']>
>['movements'];

const text = (h: Heads): HeadAmounts =>
  Object.fromEntries(HEADS.map((k) => [k, h[k].toString()]));
const sum = (h: Heads) => HEADS.reduce((s, k) => s + h[k], 0n);
const lastDay = (period: string) => {
  const [y, m] = period.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

/** Leaves out credit no supplier has filed yet. It stays in its ledger, for a later month. */
function hold(credit: Heads, held: Heads | null) {
  if (!held)
    throw new ConflictException(
      'Import GSTR-2B first to use matched credit only',
    );
  for (const k of HEADS)
    credit[k] = credit[k] > held[k] ? credit[k] - held[k] : 0n;
}

/** Set-off of input credit against output tax, its journal, and what has been filed. */
@Injectable()
export class GstSettlementService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly company: CompanyProfileService,
    private readonly returns: GstReturnsService,
    private readonly statements: Gstr2bService,
    private readonly drafts: VoucherDraftsService,
    private readonly audit: AuditLogService,
  ) {}

  async overview(tenant: TenantContext, q: GstPeriodDto) {
    const { period } = q;
    const gstin = await this.gstin(tenant, q.gstin);
    const held = await this.statements.held(tenant, gstin, period);
    const { movements, code } = await this.returns.taxMovements(
      tenant,
      gstin,
      lastDay(period),
    );
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const figures = await this.figures(db, gstin, period, movements);
      if (q.matchedOnly) hold(figures.credit, held);
      const filings = await db
        .select()
        .from(acGstFiling)
        .where(
          and(eq(acGstFiling.gstin, gstin), eq(acGstFiling.period, period)),
        );
      const result = setOff(
        figures.liability,
        figures.credit,
        this.rules(period),
      );
      return {
        gstin,
        period,
        currency: code,
        liability: text(figures.liability),
        reverseCharge: text(figures.reverseCharge),
        credit: text(figures.credit),
        used: result.used.map((u) => ({ ...u, minor: u.minor.toString() })),
        cash: text(result.cash),
        carried: text(result.carried),
        cashTotalMinor: (
          sum(result.cash) + sum(figures.reverseCharge)
        ).toString(),
        settled: figures.settled.some((s) => s.period === period),
        held: held && text(held),
        filings,
        rulesVerified: false,
      };
    });
  }

  async settle(tenant: TenantContext, dto: GstSettleDto) {
    const gstin = await this.gstin(tenant, dto.gstin);
    const { movements, code } = await this.returns.taxMovements(
      tenant,
      gstin,
      lastDay(dto.period),
    );
    if (dto.date <= lastDay(dto.period))
      throw new BadRequestException('Settle after the month has ended');
    const interest = BigInt(dto.interestMinor ?? '0');
    const charges = interest + BigInt(dto.lateFeeMinor ?? '0');
    if (charges > 0n && !dto.chargesLedgerId)
      throw new BadRequestException('Choose a ledger for interest and fees');
    const held = dto.matchedOnly
      ? await this.statements.held(tenant, gstin, dto.period)
      : null;
    const done = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':ac-gst:' || ${gstin}))`,
        );
        const figures = await this.figures(tx, gstin, dto.period, movements);
        if (dto.matchedOnly) hold(figures.credit, held);
        if (figures.settled.some((s) => s.period >= dto.period))
          throw new ConflictException(
            'This month, or a later one, is already set off',
          );
        const result = setOff(
          figures.liability,
          figures.credit,
          this.rules(dto.period),
        );
        const used = noTax();
        for (const u of result.used) used[u.credit] += u.minor;
        const cash = sum(result.cash) + sum(figures.reverseCharge);
        const lines: Array<{
          ledgerId: string;
          side: 'debit' | 'credit';
          minor: string;
        }> = [];
        const add = (
          ledgerId: string | undefined,
          side: 'debit' | 'credit',
          minor: bigint,
        ) => {
          if (minor <= 0n) return;
          if (!ledgerId)
            throw new ConflictException('A tax head has no ledger');
          lines.push({ ledgerId, side, minor: minor.toString() });
        };
        for (const head of HEADS) {
          add(figures.ledgers.output[head], 'debit', figures.liability[head]);
          add(
            figures.ledgers.reverse[head],
            'debit',
            figures.reverseCharge[head],
          );
          add(figures.ledgers.input[head], 'credit', used[head]);
        }
        if (charges > 0n) {
          await this.assertLedger(tx, dto.chargesLedgerId!, 'expense');
          add(dto.chargesLedgerId, 'debit', charges);
        }
        await this.assertLedger(tx, dto.paidFromLedgerId, 'asset');
        add(dto.paidFromLedgerId, 'credit', cash + charges);
        if (!lines.length)
          throw new ConflictException('There is nothing to set off');
        const [type] = await tx
          .select({ id: acVoucherType.id })
          .from(acVoucherType)
          .where(
            and(
              eq(acVoucherType.kind, 'journal'),
              eq(acVoucherType.isActive, true),
            ),
          )
          .orderBy(acVoucherType.code)
          .limit(1);
        if (!type)
          throw new ConflictException('Set up a journal voucher type first');
        const moved = await this.drafts.moveWithin(tenant, tx, 'journal', {
          voucherTypeId: type.id,
          voucherDate: dto.date,
          currency: code,
          narration: `GST set-off ${gstin} ${dto.period}`,
          lines,
        });
        const [row] = await tx
          .insert(acGstSettlement)
          .values({
            gstin,
            period: dto.period,
            liability: text(figures.liability),
            reverseCharge: text(figures.reverseCharge),
            creditUsed: text(used),
            cashMinor: cash,
            chargesMinor: charges,
            currency: code,
            draftId: moved.id,
            createdBy: tenant.userId,
          })
          .returning();
        return {
          id: row.id,
          draftId: moved.id,
          posted: Boolean(moved.posted),
          cashMinor: cash.toString(),
        };
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.gst.set_off',
      metadata: { gstin, period: dto.period, settlementId: done.id },
    });
    return done;
  }

  async recordFiling(tenant: TenantContext, dto: GstFilingDto) {
    const gstin = await this.gstin(tenant, dto.gstin);
    const values = {
      filedOn: dto.filedOn,
      reference: dto.reference ?? null,
      recordedBy: tenant.userId,
      recordedAt: new Date(),
    };
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(acGstFiling)
        .values({
          gstin,
          period: dto.period,
          returnType: dto.returnType,
          ...values,
        })
        .onConflictDoUpdate({
          target: [
            acGstFiling.gstin,
            acGstFiling.period,
            acGstFiling.returnType,
          ],
          set: values,
        }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.gst.filed',
      metadata: { gstin, period: dto.period, returnType: dto.returnType },
    });
    return { gstin, period: dto.period, returnType: dto.returnType };
  }

  private async gstin(tenant: TenantContext, given?: string) {
    const gstin = given ?? (await this.company.get(tenant)).gstNumber;
    if (!gstin)
      throw new ConflictException('Set a GSTIN on the company, or give one');
    return gstin;
  }

  private rules(period: string): SetOffData {
    return GST_SETOFF_RULES.resolve('accounting.gst.setoff', lastDay(period))
      .data as SetOffData;
  }

  /** What is still owed and still claimable up to the month's end, after earlier set-offs. */
  private async figures(
    db: NodePgDatabase,
    gstin: string,
    period: string,
    movements: Movements,
  ) {
    const liability = noTax();
    const reverseCharge = noTax();
    const credit = noTax();
    const ledgers: Record<'output' | 'reverse' | 'input', Ledgers> = {
      output: {},
      reverse: {},
      input: {},
    };
    for (const m of movements) {
      if (!m.head) continue;
      if (m.direction === 'output') {
        const bucket = m.reverseCharge ? 'reverse' : 'output';
        (m.reverseCharge ? reverseCharge : liability)[m.head] += m.minor;
        ledgers[bucket][m.head] = m.ledgerId;
      } else if (m.recoverable === 'full') {
        credit[m.head] += m.minor;
        ledgers.input[m.head] = m.ledgerId;
      }
    }
    // Credit given back or taken again up to the month's end, as its journals were posted.
    const adjusted = await db.execute(sql`
      SELECT lower(t.component) AS component,
             sum(CASE WHEN a.kind = 'reversal' THEN -a.amount_minor ELSE a.amount_minor END)::text AS minor
      FROM ac_itc_adjustments a
      JOIN ac_tax_lines t ON t.id = a.tax_line_id
      JOIN ac_voucher_drafts d ON d.id = a.draft_id AND d.status = 'posted'
      JOIN ac_vouchers v ON v.id = d.voucher_id
      JOIN ac_tax_documents doc ON doc.voucher_id = t.voucher_id
      WHERE doc.seller_gstin = ${gstin}
        AND v.voucher_date <= ${lastDay(period)}::date
        AND NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = v.id
          AND r.voucher_date <= ${lastDay(period)}::date)
      GROUP BY 1`);
    for (const row of adjusted.rows as Array<{
      component: string;
      minor: string;
    }>) {
      const head = this.headOf(row.component, period);
      if (head) credit[head] += BigInt(row.minor);
    }
    const settled = await db
      .select({ s: acGstSettlement })
      .from(acGstSettlement)
      .innerJoin(acVoucherDraft, eq(acVoucherDraft.id, acGstSettlement.draftId))
      .where(
        and(
          eq(acGstSettlement.gstin, gstin),
          sql`${acVoucherDraft.status} <> 'cancelled'`,
          sql`NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acVoucherDraft.voucherId})`,
        ),
      );
    for (const { s } of settled) {
      for (const head of HEADS) {
        liability[head] -= BigInt(s.liability[head] ?? '0');
        reverseCharge[head] -= BigInt(s.reverseCharge[head] ?? '0');
        credit[head] -= BigInt(s.creditUsed[head] ?? '0');
      }
    }
    // More returns than sales leaves nothing to pay; the rest carries forward.
    for (const h of [liability, reverseCharge, credit])
      for (const head of HEADS) if (h[head] < 0n) h[head] = 0n;
    return {
      liability,
      reverseCharge,
      credit,
      ledgers,
      settled: settled.map((r) => r.s),
    };
  }

  private headOf(component: string, period: string): TaxHead | undefined {
    return GST_RETURN_RULES.resolve<GstReturnData>(
      'accounting.gst.returns',
      lastDay(period),
    ).data.heads[component];
  }

  private async assertLedger(
    tx: NodePgDatabase,
    id: string,
    nature: 'asset' | 'expense',
  ) {
    const [ledger] = await tx
      .select({ nature: acLedger.nature })
      .from(acLedger)
      .where(eq(acLedger.id, id));
    if (ledger?.nature !== nature)
      throw new BadRequestException(`Choose an ${nature} ledger`);
  }
}
