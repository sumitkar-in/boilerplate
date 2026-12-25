import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, or } from 'drizzle-orm';
import type { AttachmentSubject, ActivityEntry } from '@boilerplate/contracts';
import { ApprovalsService } from '../../core/approvals';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { UsersService } from '../../core/users/users.service';
import { scopeCondition } from './branch-scope';
import { acAttachment } from './entities/attachment';
import { acComment } from './entities/comment';
import { acVoucher } from './entities/voucher';
import { acVoucherDraft } from './entities/voucher-draft';
import { recordSubject } from './record-subject';

type Entry = Omit<ActivityEntry, 'actorName'> & { actorId: string | null };

/**
 * What happened to a voucher or draft: comments, files, approval steps, posting and reversal. It is read from
 * the records themselves, never from the audit log, which only owners and admins may see.
 */
@Injectable()
export class AccountingActivityService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly approvals: ApprovalsService,
    private readonly users: UsersService,
  ) {}

  async comment(
    tenant: TenantContext,
    type: AttachmentSubject,
    id: string,
    body: string,
  ) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await recordSubject(tx, type, id, scope);
        const [row] = await tx
          .insert(acComment)
          .values({
            subjectType: type,
            subjectId: id,
            body,
            authorId: tenant.userId,
          })
          .returning({ id: acComment.id });
        return row;
      }),
    );
  }

  /** A voucher posted from a draft carries the draft's history with it. */
  async timeline(
    tenant: TenantContext,
    type: AttachmentSubject,
    id: string,
  ): Promise<ActivityEntry[]> {
    const scope = await this.access.scope(tenant);
    const entries = await this.tenantDb.withTenantDb(tenant, async (db) => {
      await recordSubject(db, type, id, scope);
      const drafts = await db
        .select()
        .from(acVoucherDraft)
        .where(
          type === 'voucher'
            ? eq(acVoucherDraft.voucherId, id)
            : eq(acVoucherDraft.id, id),
        );
      const voucherId = type === 'voucher' ? id : drafts[0]?.voucherId;
      const subjects = (table: typeof acComment | typeof acAttachment) =>
        or(
          and(eq(table.subjectType, type), eq(table.subjectId, id)),
          drafts.length
            ? and(
                eq(table.subjectType, 'voucher-draft'),
                inArray(
                  table.subjectId,
                  drafts.map((d) => d.id),
                ),
              )
            : undefined,
          voucherId
            ? and(
                eq(table.subjectType, 'voucher'),
                eq(table.subjectId, voucherId),
              )
            : undefined,
        );
      const found: Entry[] = [];
      for (const d of drafts) {
        found.push({ type: 'created', at: d.createdAt, actorId: d.createdBy });
        if (!d.approvalRequestId) continue;
        for (const a of await this.approvals.history(db, d.approvalRequestId))
          found.push({
            type: `approval:${a.action}`,
            at: a.createdAt,
            actorId: a.actorId,
            text: a.note ?? undefined,
          });
      }
      for (const c of await db
        .select()
        .from(acComment)
        .where(subjects(acComment))
        .orderBy(asc(acComment.createdAt)))
        found.push({
          type: 'comment',
          at: c.createdAt,
          actorId: c.authorId,
          text: c.body,
        });
      for (const f of await db
        .select()
        .from(acAttachment)
        .where(subjects(acAttachment)))
        found.push({
          type: 'attachment',
          at: f.createdAt,
          actorId: f.uploadedBy,
          text: f.fileName,
        });
      if (voucherId) {
        const vouchers = await db
          .select()
          .from(acVoucher)
          .where(
            and(
              or(
                eq(acVoucher.id, voucherId),
                eq(acVoucher.reversalOfId, voucherId),
              ),
              // A reversal may sit in another branch; only what the caller may see is listed.
              scopeCondition(acVoucher.branchId, scope),
            ),
          );
        for (const v of vouchers)
          found.push({
            type: v.id === voucherId ? 'posted' : 'reversed',
            at: v.createdAt,
            actorId: v.createdBy,
          });
      }
      return found;
    });
    const names = await this.users.namesOf([
      ...new Set(entries.flatMap((e) => (e.actorId ? [e.actorId] : []))),
    ]);
    return entries
      .sort((a, b) => a.at.getTime() - b.at.getTime())
      .map(({ actorId, ...e }) => ({
        ...e,
        actorName: (actorId && names.get(actorId)) || null,
      }));
  }
}
