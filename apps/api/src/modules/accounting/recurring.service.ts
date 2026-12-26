import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import { permits } from '../../core/approvals';
import { MemberAccessService } from '../../core/tenants/member-access.service';
import { NotificationsService } from '../notifications';
import { BranchAccessService } from '../../core/org';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  HttpException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RECURRING_KINDS, type RecurringKind } from '@boilerplate/contracts';
import { and, desc, eq, inArray, isNotNull, lte, sql } from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { occurrence, shiftDate } from './domain/recurrence';
import type { RecurringDto, UpdateRecurringDto } from './dto/recurring.dto';
import { acRecurringRun, acRecurringTemplate } from './entities/recurring';
import { acVoucherDraft } from './entities/voucher-draft';
import { VoucherDraftsService } from './voucher-drafts.service';

type Template = typeof acRecurringTemplate.$inferSelect;

/** Repeats a draft on a schedule. Nothing here posts but through the draft it makes. */
@Injectable()
export class RecurringService {
  private readonly logger = new Logger(RecurringService.name);

  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly drafts: VoucherDraftsService,
    private readonly config: ConfigService,
    private readonly access: BranchAccessService,
    private readonly members: MemberAccessService,
    private readonly notifications: NotificationsService,
    private readonly features: FeatureFlagsService,
  ) {}

  async findAll(tenant: TenantContext, query: ListQueryDto) {
    const scope = await this.access.scope(tenant);
    const limited =
      scope === null
        ? undefined
        : inArray(sql`${acRecurringTemplate.payload} ->> 'branchId'`, [
            ...scope,
          ]);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(
        db,
        acRecurringTemplate,
        query,
        {
          fields: {
            name: acRecurringTemplate.name,
            nextDate: acRecurringTemplate.nextDate,
            createdAt: acRecurringTemplate.createdAt,
          },
          searchFields: ['name'],
          defaultSort: { field: 'createdAt', direction: 'desc' },
        },
        limited ? [limited] : [],
      ),
    );
  }

  async create(tenant: TenantContext, dto: RecurringDto) {
    if (dto.endDate && dto.endDate < dto.startDate)
      throw new BadRequestException('The end date is before the start date');
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select()
        .from(acVoucherDraft)
        .where(eq(acVoucherDraft.id, dto.draftId));
      const draft = assertFound(row, 'Voucher draft');
      // It will post in its creator's name.
      if (draft.createdBy !== tenant.userId)
        throw new ConflictException('Only your own draft can be repeated');
      if (!(RECURRING_KINDS as readonly string[]).includes(draft.kind))
        throw new BadRequestException(`A ${draft.kind} cannot repeat`);
      const { clientKey, ...payload } = draft.payload;
      void clientKey;
      const [made] = await db
        .insert(acRecurringTemplate)
        .values({
          name: dto.name,
          kind: draft.kind as RecurringKind,
          payload,
          frequency: dto.frequency,
          startDate: dto.startDate,
          endDate: dto.endDate,
          nextDate: dto.startDate,
          autoPost: dto.autoPost ?? false,
          createdBy: tenant.userId,
        })
        .returning();
      return made;
    });
  }

  /** Changes what happens from the next date on; what was already made stays. */
  update(tenant: TenantContext, id: string, dto: UpdateRecurringDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [found] = await tx
          .select()
          .from(acRecurringTemplate)
          .where(eq(acRecurringTemplate.id, id))
          .for('update');
        const t = assertFound(found, 'Recurring entry');
        // It posts in its creator's name, so only they change what it posts.
        if (t.createdBy !== tenant.userId)
          throw new ConflictException('Only its creator changes this entry');
        const endDate = dto.endDate === undefined ? t.endDate : dto.endDate;
        if (endDate && t.nextDate && endDate < t.nextDate)
          throw new BadRequestException('The end date is before the next date');
        // A new frequency counts from the next date.
        const restart =
          dto.frequency && dto.frequency !== t.frequency && t.nextDate
            ? { startDate: t.nextDate, occurrences: 0 }
            : {};
        const [row] = await tx
          .update(acRecurringTemplate)
          .set({
            name: dto.name ?? t.name,
            frequency: dto.frequency ?? t.frequency,
            autoPost: dto.autoPost ?? t.autoPost,
            endDate,
            ...restart,
          })
          .where(eq(acRecurringTemplate.id, id))
          .returning();
        return row;
      }),
    );
  }

  async setPaused(tenant: TenantContext, id: string, paused: boolean) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(acRecurringTemplate)
        .set({ paused })
        .where(eq(acRecurringTemplate.id, id))
        .returning(),
    );
    if (!row) throw new NotFoundException('Recurring entry not found');
    return row;
  }

  runs(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(acRecurringRun)
        .where(eq(acRecurringRun.templateId, id))
        .orderBy(desc(acRecurringRun.dueDate))
        .limit(this.catchUp()),
    );
  }

  /** Makes every entry due by `today`; a failed date is retried next time and holds back those after it. */
  async sweep(tenant: TenantContext, today: string): Promise<number> {
    const due = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(acRecurringTemplate)
        .where(
          and(
            eq(acRecurringTemplate.paused, false),
            isNotNull(acRecurringTemplate.nextDate),
            lte(acRecurringTemplate.nextDate, today),
          ),
        ),
    );
    let made = 0;
    for (const template of due) made += await this.run(tenant, template, today);
    return made;
  }

  private async run(tenant: TenantContext, t: Template, today: string) {
    const member = await this.members.resolve(tenant.tenantId, t.createdBy);
    const as = {
      ...tenant,
      userId: t.createdBy,
      permissions: member?.permissions ?? new Set<string>(),
    };
    if (!member || !mayStill(as, t.autoPost)) {
      const error = 'Its creator may no longer post: the entry is paused';
      await this.record(tenant, t.id, t.nextDate!, { error });
      await this.advance(tenant, t.id, { paused: true, lastError: error });
      return 0;
    }
    let { nextDate, occurrences } = t;
    let made = 0;
    while (nextDate && nextDate <= today && made < this.catchUp()) {
      try {
        const draftId = await this.make(as, t, nextDate);
        occurrences += 1;
        const following = occurrence(t.startDate, t.frequency, occurrences);
        await this.record(tenant, t.id, nextDate, { draftId, error: null });
        nextDate = t.endDate && following > t.endDate ? null : following;
        made += 1;
        await this.advance(tenant, t.id, { nextDate, occurrences });
      } catch (e) {
        // Only our own messages are kept: a database error carries query values.
        const error =
          e instanceof HttpException
            ? e.message
            : 'It could not be made; see the server log';
        if (!(e instanceof HttpException))
          this.logger.error(
            `Recurring entry ${t.id} failed: ${e instanceof Error ? e.name : 'unknown'}`,
          );
        await this.record(tenant, t.id, nextDate!, { error });
        await this.advance(tenant, t.id, { lastError: error });
        // Once per failure, not on every retry of it.
        if (t.lastError !== error)
          await this.tell(tenant, member.email, t, nextDate!, error);
        break;
      }
    }
    return made;
  }

  /** A mail that cannot be sent is logged; it never stops the sweep. */
  private async tell(
    tenant: TenantContext,
    email: string,
    t: Template,
    date: string,
    error: string,
  ) {
    if (!(await this.features.isEnabled(tenant.tenantId, 'notifications')))
      return;
    try {
      await this.notifications.sendEmail(
        tenant,
        email,
        `Recurring entry failed: ${t.name}`,
        `The entry due on ${date} could not be made: ${error}`,
      );
    } catch (e) {
      this.logger.error(
        `Could not mail about recurring entry ${t.id}: ${e instanceof Error ? e.name : 'unknown'}`,
      );
    }
  }

  private async make(as: TenantContext, t: Template, date: string) {
    const key = `recurring:${t.id}:${date}`;
    const draft = await this.drafts.fromTemplate(
      as,
      t.kind,
      dated(t.payload, date),
      date,
      key,
    );
    if (t.autoPost) await this.drafts.finish(as, draft, t.payload.document);
    return draft.id;
  }

  private record(
    tenant: TenantContext,
    templateId: string,
    dueDate: string,
    outcome: { draftId?: string; error: string | null },
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(acRecurringRun)
        .values({ templateId, dueDate, ...outcome })
        .onConflictDoUpdate({
          target: [acRecurringRun.templateId, acRecurringRun.dueDate],
          set: outcome,
        }),
    );
  }

  private advance(
    tenant: TenantContext,
    id: string,
    set: Partial<
      Pick<Template, 'nextDate' | 'occurrences' | 'lastError' | 'paused'>
    >,
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(acRecurringTemplate)
        .set({ lastError: null, ...set })
        .where(eq(acRecurringTemplate.id, id)),
    );
  }

  private catchUp() {
    return this.config.getOrThrow<number>('ACCOUNTING_RECURRING_CATCH_UP');
  }
}

/** Whether the creator still holds what making, and posting, the entry needs. */
const mayStill = (as: TenantContext, autoPost: boolean) =>
  permits(as, 'accounting:voucher-drafts:create') &&
  (!autoPost || permits(as, 'accounting:vouchers:create'));

/**
 * The template's contents as of one date: due dates keep their distance from the entry date, bill numbers get
 * the date so they stay unique, and a cheque is never reused.
 */
function dated(payload: Template['payload'], date: string) {
  const move = (due?: string) =>
    due && shiftDate(due, payload.voucherDate, date);
  const { instrumentNo, instrumentDate, document, ...rest } = payload;
  void instrumentNo;
  void instrumentDate;
  const lines = rest.lines.map((line) =>
    line.bill
      ? {
          ...line,
          bill: {
            billNo: `${line.bill.billNo}-${date}`,
            dueDate: move(line.bill.dueDate),
          },
        }
      : line,
  );
  if (document?.type !== 'expense' && document?.type !== 'income')
    return { ...rest, lines, document };
  const { input } = document;
  return {
    ...rest,
    lines,
    document: {
      ...document,
      input: {
        ...input,
        billNo: input.billNo && `${input.billNo}-${date}`,
        dueDate: move(input.dueDate),
      },
    },
  };
}
