import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  OnModuleInit,
} from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { APPROVAL_DECIDED_EVENT } from '@boilerplate/contracts';
import { ApprovalsService, permits } from '../../core/approvals';
import { boundedKey } from '../../core/common/idempotency-key';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { EventRegistry } from '../../core/events/event-registry.service';
import type {
  EventEnvelope,
  EventHandlerContext,
} from '../../core/events/events.types';
import { allocate, currency, money } from '../../core/money';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { TenantClock } from '../../core/tenants/tenant-clock';
import { AccountingSettingsService, PostingService } from '../accounting';
import { EmployeesService } from '../employees';
import {
  DocumentsService,
  UserLinksService,
  type UploadedDocument,
} from '../people';
import { AdjustmentsService } from './adjustments.service';
import { ClaimPolicyService } from './claim-policy.service';
import { addMonths } from './domain/months';
import type { ClaimDto, PayClaimDto } from './dto/claim.dto';
import { prClaim, prClaimCategory } from './entities/claim';
import { PayrollSettingsService } from './payroll-settings.service';
import { StructuresService } from './structures.service';

export const CLAIM_SUBJECT = 'payroll.claim';
const DECIDE = 'payroll:adjustments:approve';
type Claim = typeof prClaim.$inferSelect;
const out = (row: Claim) => ({
  ...row,
  amountMinor: row.amountMinor.toString(),
});

/**
 * Money an employee asks for. A reimbursement is paid with the next run once approved; an advance is paid
 * out first and then recovered from pay in instalments.
 */
@Injectable()
export class ClaimsService implements OnModuleInit {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly events: EventRegistry,
    private readonly approvals: ApprovalsService,
    private readonly adjustments: AdjustmentsService,
    private readonly settings: PayrollSettingsService,
    private readonly structures: StructuresService,
    private readonly documents: DocumentsService,
    private readonly links: UserLinksService,
    private readonly employees: EmployeesService,
    private readonly posting: PostingService,
    private readonly accounting: AccountingSettingsService,
    private readonly clock: TenantClock,
    private readonly policy: ClaimPolicyService,
  ) {}

  onModuleInit() {
    this.events.register({
      eventType: APPROVAL_DECIDED_EVENT,
      name: 'payroll.apply-claim-approval',
      featureKey: 'payroll',
      handle: (event, ctx) => this.apply(event, ctx),
    });
  }

  /** What the person may ask for, and their own claims. */
  async mine(tenant: TenantContext) {
    const me = await this.links.self(tenant);
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(prClaim)
        .where(eq(prClaim.employeeId, me.id))
        .orderBy(desc(prClaim.createdAt))
        .limit(50),
    );
    const settings = await this.settings.get(tenant);
    const categories = await this.policy.categories(tenant, true);
    return {
      categories: categories.map((c) => ({ id: c.id, name: c.name })),
      maxInstalments: settings.advanceMaxInstalments,
      rows: rows.map(out),
    };
  }

  async create(tenant: TenantContext, dto: ClaimDto, file?: UploadedDocument) {
    const me = await this.links.self(tenant);
    if (BigInt(dto.amountMinor) <= 0n)
      throw new BadRequestException('Enter an amount');
    const today = await this.clock.today(tenant);
    const settings = await this.settings.get(tenant);
    const assignment = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.structures.inForce(db, me.id, today),
    );
    if (!assignment)
      throw new ConflictException('Your pay has not been set up yet');
    const reimbursement = dto.kind === 'reimbursement';
    if (reimbursement) {
      const active = await this.policy.categories(tenant, true);
      if (!active.some((c) => c.id === dto.categoryId))
        throw new BadRequestException('Choose a category');
      if (!file) throw new BadRequestException('Attach the receipt');
    } else {
      if (!settings.advanceLedgerId)
        throw new ConflictException('Salary advances are not set up yet');
      if ((dto.instalments ?? 1) > settings.advanceMaxInstalments)
        throw new BadRequestException(
          `An advance is repaid in at most ${settings.advanceMaxInstalments} months`,
        );
    }
    const claimMonth = today.slice(0, 7);
    const limited = reimbursement && {
      employeeId: me.id,
      categoryId: dto.categoryId!,
      amountMinor: BigInt(dto.amountMinor),
      currency: assignment.assignment.currency,
      claimMonth,
    };
    // Checked before the receipt is stored, so a refused claim leaves nothing on the person's record.
    if (limited)
      await this.tenantDb.withTenantDb(tenant, (db) =>
        db.transaction((tx) => this.policy.assertWithinLimits(tx, limited)),
      );
    const document = file
      ? await this.documents.upload(
          tenant,
          me.id,
          { category: 'other', title: 'Claim receipt' },
          file,
        )
      : null;
    const person = await this.employees.findOne(tenant, me.id);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        // And again under the lock: another claim may have come in meanwhile.
        if (limited) await this.policy.assertWithinLimits(tx, limited);
        const [row] = await tx
          .insert(prClaim)
          .values({
            employeeId: me.id,
            kind: dto.kind,
            categoryId: reimbursement ? dto.categoryId : null,
            amountMinor: BigInt(dto.amountMinor),
            currency: assignment.assignment.currency,
            reason: dto.reason,
            instalments: reimbursement ? 1 : (dto.instalments ?? 1),
            documentId: document?.id,
            claimMonth,
          })
          .returning();
        await this.approvals.submit(tx, tenant, {
          subject: CLAIM_SUBJECT,
          subjectId: row.id,
          title: `${person.name}: ${dto.kind}, ${dto.reason}`,
          subjectEmployeeId: me.id,
          subjectUserId: tenant.userId,
          overridePermission: DECIDE,
        });
        return out(row);
      }),
    );
  }

  /** While nothing has been paid or turned into pay. */
  async withdraw(tenant: TenantContext, id: string) {
    const me = await this.links.self(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [claim] = await tx
          .select()
          .from(prClaim)
          .where(and(eq(prClaim.id, id), eq(prClaim.employeeId, me.id)))
          .for('update');
        assertFound(claim, 'Claim');
        const open =
          claim.status === 'pending' ||
          (claim.kind === 'advance' && claim.status === 'approved');
        if (!open) throw new ConflictException('Too late to withdraw');
        await this.approvals.withdraw(tx, tenant, CLAIM_SUBJECT, id);
        const [row] = await tx
          .update(prClaim)
          .set({ status: 'withdrawn' })
          .where(eq(prClaim.id, id))
          .returning();
        return out(row);
      }),
    );
  }

  async list(tenant: TenantContext, q: ListQueryDto) {
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, prClaim, q, {
        fields: { createdAt: prClaim.createdAt, status: prClaim.status },
        searchFields: ['reason'],
        defaultSort: { field: 'createdAt', direction: 'desc' },
      }),
    );
    const names = await this.employees.namesOf(
      tenant,
      page.rows.map((r) => r.employeeId),
    );
    return {
      ...page,
      rows: page.rows.map((r) => ({
        ...out(r),
        employeeName: names.get(r.employeeId) ?? '',
      })),
    };
  }

  /** The receipt, for whoever claimed it, was asked to decide it, or may see adjustments. */
  async receipt(tenant: TenantContext, id: string) {
    const claim = await this.find(tenant, id);
    const me = await this.links.self(tenant).catch(() => null);
    const allowed =
      claim.employeeId === me?.id ||
      permits(tenant, 'payroll:adjustments:read') ||
      (await this.approvals.assignedToMe(tenant, CLAIM_SUBJECT, [id])).size > 0;
    if (!allowed) throw new ForbiddenException('Not yours to see');
    if (!claim.documentId) assertFound(undefined, 'Receipt');
    return this.documents.download(tenant, claim.employeeId, claim.documentId!);
  }

  /** Pays an approved advance from a bank or payable ledger and schedules its recovery, together. */
  async pay(tenant: TenantContext, id: string, dto: PayClaimDto) {
    const today = await this.clock.today(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [claim] = await tx
          .select()
          .from(prClaim)
          .where(eq(prClaim.id, id))
          .for('update');
        assertFound(claim, 'Claim');
        if (claim.kind !== 'advance' || claim.status !== 'approved')
          throw new ConflictException('Only an approved advance is paid here');
        const { advanceLedgerId } = await this.settings.read(tx);
        if (!advanceLedgerId)
          throw new ConflictException(
            'Set the employee advances ledger in payroll settings first',
          );
        const paidOn = dto.paidOn ?? today;
        const { voucher } = await this.posting.postWithin(tx, {
          voucherTypeId: await this.accounting.journalVoucherTypeId(tx),
          voucherDate: paidOn,
          currency: claim.currency,
          narration: 'Salary advance',
          source: { type: 'payroll.claim', id },
          idempotencyKey: boundedKey(`payroll:claim:${id}:pay`),
          actorId: tenant.userId,
          lines: [
            {
              ledgerId: advanceLedgerId,
              side: 'debit',
              minor: claim.amountMinor,
            },
            {
              ledgerId: dto.ledgerId,
              side: 'credit',
              minor: claim.amountMinor,
            },
          ],
        });
        const parts = allocate(
          money(claim.amountMinor, currency(claim.currency)),
          Array.from({ length: claim.instalments }, () => 1n),
        );
        for (const [n, part] of parts.entries())
          if (part.minor > 0n)
            await this.adjustments.createIn(tx, {
              employeeId: claim.employeeId,
              kind: 'recovery',
              amountMinor: part.minor,
              currency: claim.currency,
              reason: `Salary advance ${n + 1}/${claim.instalments}`,
              month: addMonths(paidOn.slice(0, 7), n),
              taxable: false,
              payableLedgerId: advanceLedgerId,
              source: 'claim',
              sourceId: `${id}:${n + 1}`,
              createdBy: tenant.userId,
            });
        const [row] = await tx
          .update(prClaim)
          .set({
            status: 'paid',
            voucherId: voucher.id,
            paidBy: tenant.userId,
            paidAt: new Date(),
          })
          .where(eq(prClaim.id, id))
          .returning();
        return out(row);
      }),
    );
  }

  private async find(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(prClaim).where(eq(prClaim.id, id)),
    );
    return assertFound(row, 'Claim');
  }

  /** A reimbursement becomes pay on approval; an advance waits to be paid. */
  private async apply(event: EventEnvelope, ctx: EventHandlerContext) {
    const { subject, subjectId, outcome } = event.payload as {
      subject: string;
      subjectId: string;
      outcome: 'approved' | 'rejected';
    };
    if (subject !== CLAIM_SUBJECT) return;
    const [claim] = await ctx.tx
      .update(prClaim)
      .set({ status: outcome })
      .where(
        and(eq(prClaim.id, subjectId), inArray(prClaim.status, ['pending'])),
      )
      .returning();
    if (claim?.kind !== 'reimbursement' || outcome !== 'approved') return;
    const [category] = await ctx.tx
      .select()
      .from(prClaimCategory)
      .where(eq(prClaimCategory.id, claim.categoryId!));
    const today = await this.clock.today({ tenantId: ctx.tenant.id });
    await this.adjustments.createIn(ctx.tx, {
      employeeId: claim.employeeId,
      kind: 'reimbursement',
      amountMinor: claim.amountMinor,
      currency: claim.currency,
      reason: claim.reason,
      month: today.slice(0, 7),
      taxable: false,
      expenseLedgerId: category.expenseLedgerId,
      source: 'claim',
      sourceId: claim.id,
      createdBy: event.actorId,
    });
  }
}
