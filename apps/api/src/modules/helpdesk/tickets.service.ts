import { ConflictException, Injectable } from '@nestjs/common';
import type { HelpdeskKind } from '@boilerplate/contracts';
import { and, asc, eq, inArray, type SQL } from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { PeopleScope, UserLinksService } from '../people';
import { isOverdue, resolvedAtFor } from './domain/sla';
import { afterEmployeeReply, canMove } from './domain/status';
import type {
  NewTicketDto,
  StaffReplyDto,
  TicketQueryDto,
  TicketUpdateDto,
} from './dto/tickets.dto';
import { hrTicket, hrTicketReply } from './entities/tickets';
import { SlaService } from './sla.service';

const listConfig: ListQueryConfig = {
  fields: {
    subject: hrTicket.subject,
    status: hrTicket.status,
    createdAt: hrTicket.createdAt,
  },
  searchFields: ['subject'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

const late = <T extends { dueAt: Date | null; resolvedAt: Date | null }>(
  row: T,
) => ({ ...row, overdue: isOverdue(row, new Date()) });

/**
 * Every staff read and write names the kinds its route may touch, so a grievance is "not found" anywhere
 * but the grievance routes. Branch-limited staff see only their branches' people.
 */
@Injectable()
export class TicketsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly links: UserLinksService,
    private readonly employees: EmployeesService,
    private readonly scope: PeopleScope,
    private readonly sla: SlaService,
  ) {}

  async mine(tenant: TenantContext, query: TicketQueryDto) {
    const { id } = await this.links.self(tenant);
    return this.page(tenant, query, [eq(hrTicket.employeeId, id)]);
  }

  async raise(tenant: TenantContext, dto: NewTicketDto) {
    const { id } = await this.links.self(tenant);
    const [row] = await this.tenantDb.withTenantDb(tenant, async (db) =>
      db
        .insert(hrTicket)
        .values({
          ...dto,
          employeeId: id,
          dueAt: await this.sla.dueFor(db, 'normal', new Date()),
        })
        .returning(),
    );
    return late(row);
  }

  async myTicket(tenant: TenantContext, ticketId: string) {
    const ticket = await this.own(tenant, ticketId);
    return {
      ...late(ticket),
      replies: await this.replies(tenant, ticketId, false),
    };
  }

  async myReply(tenant: TenantContext, ticketId: string, body: string) {
    const ticket = await this.own(tenant, ticketId);
    const status = afterEmployeeReply(ticket.status);
    if (!status)
      throw new ConflictException('This ticket is closed. Raise a new one');
    await this.write(
      tenant,
      ticketId,
      { body, internal: false },
      {
        status,
        resolvedAt: resolvedAtFor(ticket.status, status, new Date()),
      },
    );
    return this.myTicket(tenant, ticketId);
  }

  async queue(
    tenant: TenantContext,
    kinds: HelpdeskKind[],
    query: TicketQueryDto,
  ) {
    const only = await this.scope.employeeIds(tenant);
    const page = await this.page(tenant, query, [
      inArray(hrTicket.kind, kinds),
      ...(only ? [inArray(hrTicket.employeeId, only)] : []),
    ]);
    return this.employees.named(tenant, page);
  }

  async ticket(tenant: TenantContext, kinds: HelpdeskKind[], id: string) {
    const row = await this.visible(tenant, kinds, id);
    const names = await this.employees.namesOf(tenant, [row.employeeId]);
    return {
      ...late(row),
      employeeName: names.get(row.employeeId) ?? '',
      takenByMe: row.assigneeUserId === tenant.userId,
      replies: await this.replies(tenant, id, true),
    };
  }

  async reply(
    tenant: TenantContext,
    kinds: HelpdeskKind[],
    id: string,
    dto: StaffReplyDto,
  ) {
    const row = await this.visible(tenant, kinds, id);
    if (row.status === 'closed')
      throw new ConflictException('This ticket is closed');
    const internal = dto.internal ?? false;
    await this.write(tenant, id, { body: dto.body, internal }, {});
    return this.ticket(tenant, kinds, id);
  }

  async update(
    tenant: TenantContext,
    kinds: HelpdeskKind[],
    id: string,
    dto: TicketUpdateDto,
  ) {
    const row = await this.visible(tenant, kinds, id);
    if (dto.status && dto.status !== row.status) {
      if (!canMove(row.status, dto.status))
        throw new ConflictException(
          `A ${row.status} ticket cannot become ${dto.status}`,
        );
    }
    const assigneeUserId =
      dto.mine === undefined ? undefined : dto.mine ? tenant.userId : null;
    await this.tenantDb.withTenantDb(tenant, async (db) =>
      db
        .update(hrTicket)
        .set({
          status: dto.status,
          assigneeUserId,
          priority: dto.priority,
          // The clock still runs from when it was raised.
          dueAt:
            dto.priority && dto.priority !== row.priority
              ? await this.sla.dueFor(db, dto.priority, row.createdAt)
              : undefined,
          resolvedAt: dto.status
            ? resolvedAtFor(row.status, dto.status, new Date())
            : undefined,
          updatedAt: new Date(),
        })
        .where(eq(hrTicket.id, id)),
    );
    return this.ticket(tenant, kinds, id);
  }

  private page(tenant: TenantContext, query: TicketQueryDto, where: SQL[]) {
    if (query.status) where.push(eq(hrTicket.status, query.status));
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const page = await listAndCount(db, hrTicket, query, listConfig, where);
      return { ...page, rows: page.rows.map(late) };
    });
  }

  private async own(tenant: TenantContext, ticketId: string) {
    const { id } = await this.links.self(tenant);
    return this.one(tenant, [
      eq(hrTicket.id, ticketId),
      eq(hrTicket.employeeId, id),
    ]);
  }

  private async visible(
    tenant: TenantContext,
    kinds: HelpdeskKind[],
    id: string,
  ) {
    const row = await this.one(tenant, [
      eq(hrTicket.id, id),
      inArray(hrTicket.kind, kinds),
    ]);
    await this.scope.assertEmployee(tenant, row.employeeId);
    return row;
  }

  private async one(tenant: TenantContext, where: SQL[]) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrTicket)
        .where(and(...where)),
    );
    return assertFound(row, 'Ticket');
  }

  /** Internal notes are left out in the query itself for the employee. */
  private replies(tenant: TenantContext, ticketId: string, staff: boolean) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrTicketReply)
        .where(
          and(
            eq(hrTicketReply.ticketId, ticketId),
            staff ? undefined : eq(hrTicketReply.internal, false),
          ),
        )
        .orderBy(asc(hrTicketReply.createdAt)),
    );
  }

  private write(
    tenant: TenantContext,
    ticketId: string,
    reply: { body: string; internal: boolean },
    change: {
      status?: (typeof hrTicket.$inferSelect)['status'];
      resolvedAt?: Date | null;
    },
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx
          .insert(hrTicketReply)
          .values({ ...reply, ticketId, authorUserId: tenant.userId });
        await tx
          .update(hrTicket)
          .set({ ...change, updatedAt: new Date() })
          .where(eq(hrTicket.id, ticketId));
      }),
    );
  }
}
