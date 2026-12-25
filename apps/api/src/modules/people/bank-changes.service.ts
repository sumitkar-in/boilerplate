import {
  HR_BANK_CHANGE_SUBJECT,
  HR_BANK_KINDS,
  peoplePermission,
} from '@boilerplate/contracts';
import { ConflictException, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ApprovalsService } from '../../core/approvals';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { maskIdentifier } from './domain/hr';
import { hrIdentifier } from './entities/hr';
import { hrBankChange, type ProposedBank } from './entities/hr-bank-change';
import { PiiService } from './pii.service';
import { RulesService } from './rules.service';
import { UserLinksService } from './user-links.service';

export const isBankKind = (kind: string) =>
  (HR_BANK_KINDS as readonly string[]).includes(kind);

/** Holds a replacement of bank details until somebody other than the requester and the employee approves it. */
@Injectable()
export class BankChangesService {
  constructor(
    private readonly clock: TenantClock,
    private readonly tenantDb: TenantDbService,
    private readonly approvals: ApprovalsService,
    private readonly links: UserLinksService,
    private readonly pii: PiiService,
    private readonly rules: RulesService,
  ) {}

  /**
   * Called with a new value of a bank kind, inside the caller's transaction. A first entry is `write`, left
   * to the caller unless `always` is set. Anything that would replace a stored value is `held`; the stored value again is `unchanged`.
   */
  async hold(
    tx: NodePgDatabase,
    tenant: TenantContext,
    employeeId: string,
    kind: string,
    value: string,
    always = false,
  ): Promise<'write' | 'held' | 'unchanged'> {
    const scope = { tenantId: tenant.tenantId, employeeId, kind };
    // Locks the employee's bank rows, so two requests cannot both take the pending slot.
    const stored = await tx
      .select()
      .from(hrIdentifier)
      .where(eq(hrIdentifier.employeeId, employeeId))
      .for('update');
    const current = stored.find((r) => r.kind === kind);
    const [pending] = await tx
      .select()
      .from(hrBankChange)
      .where(
        and(
          eq(hrBankChange.employeeId, employeeId),
          eq(hrBankChange.status, 'pending'),
        ),
      )
      .for('update');
    if (!current && !pending && !always) return 'write';

    const same = !!current && this.pii.open(scope, current.value) === value;
    if (same && !pending?.proposed[kind]) return 'unchanged';
    // Adding to another person's request would make the adder its requester, and free them to approve it.
    if (pending && pending.requestedBy !== tenant.userId)
      throw new ConflictException(
        "Another person's bank change is waiting. Approve or reject it first",
      );

    const proposed: ProposedBank = { ...pending?.proposed };
    if (same) delete proposed[kind];
    else
      proposed[kind] = {
        value: this.pii.seal(scope, value),
        valueHash: this.pii.index(tenant.tenantId, kind, value),
      };
    if (pending) {
      await tx
        .update(hrBankChange)
        .set({ status: 'replaced' })
        .where(eq(hrBankChange.id, pending.id));
      await this.approvals.withdraw(
        tx,
        tenant,
        HR_BANK_CHANGE_SUBJECT,
        pending.id,
      );
    }
    if (!Object.keys(proposed).length) return 'unchanged';

    const [change] = await tx
      .insert(hrBankChange)
      .values({ employeeId, proposed, requestedBy: tenant.userId })
      .returning();
    const [subjectUserId] = await this.links.userIdsFor(tx, [employeeId]);
    // No values in the title or context: both are seen and stored outside this module.
    await this.approvals.submit(tx, tenant, {
      subject: HR_BANK_CHANGE_SUBJECT,
      subjectId: change.id,
      title: 'Bank details change',
      subjectEmployeeId: employeeId,
      subjectUserId,
      overridePermission: peoplePermission('identifiers', 'update'),
      fallbackSteps: [{ approver: { type: 'role', roleKey: 'admin' } }],
    });
    return 'held';
  }

  /** The change waiting for a decision, with old and new values masked. */
  async pending(tenant: TenantContext, employeeId: string) {
    const today = await this.clock.today(tenant);
    const change = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select()
        .from(hrBankChange)
        .where(
          and(
            eq(hrBankChange.employeeId, employeeId),
            eq(hrBankChange.status, 'pending'),
          ),
        );
      if (!row) return null;
      const stored = await db
        .select()
        .from(hrIdentifier)
        .where(eq(hrIdentifier.employeeId, employeeId));
      const values: { kind: string; from: string | null; to: string }[] = [];
      for (const [kind, next] of Object.entries(row.proposed)) {
        const rule = await this.rules.formatFor(db, kind, today);
        const scope = { tenantId: tenant.tenantId, employeeId, kind };
        const masked = (sealed: string) =>
          maskIdentifier(this.pii.open(scope, sealed), rule?.visible ?? 4);
        const old = stored.find((r) => r.kind === kind);
        values.push({
          kind,
          from: old ? masked(old.value) : null,
          to: masked(next.value),
        });
      }
      return { id: row.id, requestedBy: row.requestedBy, values };
    });
    if (!change) return null;
    const approval = await this.approvals.openFor(
      tenant,
      HR_BANK_CHANGE_SUBJECT,
      change.id,
    );
    return { ...change, approvalId: approval?.id ?? null };
  }

  /** Applies the decision, once. A replaced change is no longer pending and is left alone. */
  async decided(
    tx: NodePgDatabase,
    id: string,
    outcome: 'approved' | 'rejected',
    decidedBy: string,
  ) {
    const [change] = await tx
      .update(hrBankChange)
      .set({ status: outcome, decidedBy, decidedAt: new Date() })
      .where(and(eq(hrBankChange.id, id), eq(hrBankChange.status, 'pending')))
      .returning();
    if (!change || outcome !== 'approved') return;
    for (const [kind, stored] of Object.entries(change.proposed))
      await tx
        .insert(hrIdentifier)
        .values({ employeeId: change.employeeId, kind, ...stored })
        .onConflictDoUpdate({
          target: [hrIdentifier.employeeId, hrIdentifier.kind],
          set: { ...stored, updatedAt: new Date() },
        });
  }
}
