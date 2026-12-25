import { Injectable } from '@nestjs/common';
import { and, desc, eq, gt, ne } from 'drizzle-orm';
import { AiService } from '../../core/ai/ai.service';
import { expenseSuggestLimits } from '../../core/config/ai.config';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { scopeCondition } from './branch-scope';
import {
  fromHistory,
  ledgerSchema,
  pickedLedger,
} from './domain/expense-suggest';
import { acLedger } from './entities/ledger';
import { acVoucher, acVoucherLine } from './entities/voucher';

export type Suggestion = {
  ledgerId: string | null;
  source: 'history' | 'model' | null;
};

/** Proposes the expense account for a description. The user chooses; nothing is booked. */
@Injectable()
export class ExpenseSuggestService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly ai: AiService,
  ) {}

  async suggest(tenant: TenantContext, text: string): Promise<Suggestion> {
    const scope = await this.access.scope(tenant);
    const limits = expenseSuggestLimits();
    const { history, ledgers } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => ({
        history: await db
          .select({
            ledgerId: acVoucherLine.ledgerId,
            narration: acVoucherLine.narration,
          })
          .from(acVoucherLine)
          .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
          .innerJoin(acLedger, eq(acLedger.id, acVoucherLine.ledgerId))
          .where(
            and(
              eq(acLedger.nature, 'expense'),
              gt(acVoucherLine.debitMinor, 0n),
              ne(acVoucherLine.narration, ''),
              scopeCondition(acVoucher.branchId, scope),
            ),
          )
          .orderBy(desc(acVoucher.voucherDate))
          .limit(limits.history),
        ledgers: await db
          .select({ id: acLedger.id, name: acLedger.name })
          .from(acLedger)
          .where(
            and(eq(acLedger.nature, 'expense'), eq(acLedger.isSystem, false)),
          )
          .orderBy(acLedger.name)
          .limit(limits.ledgers),
      }),
    );
    const known = fromHistory(text, history);
    if (known) return { ledgerId: known, source: 'history' };
    const none: Suggestion = { ledgerId: null, source: null };
    if (!this.ai.enabled || ledgers.length === 0) return none;
    // A model that is slow or down leaves the choice to the user rather than failing the form.
    const answer = await this.ai
      .complete(tenant, {
        system:
          'You pick the expense account a payment belongs to. Answer with JSON only.',
        prompt: text,
        format: ledgerSchema(ledgers.map((l) => l.name)),
      })
      .catch(() => '');
    const ledgerId = pickedLedger(answer, ledgers);
    return ledgerId ? { ledgerId, source: 'model' } : none;
  }
}
