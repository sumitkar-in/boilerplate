import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, isNotNull, or, sql, type SQL } from 'drizzle-orm';
import { isEmail, isUUID } from 'class-validator';
import { InvitesService } from '../auth/invites.service';
import { AuditLogService } from '../common/audit-log.service';
import { scimLimits } from '../config/scim.config';
import { CORE_DB, type CoreDb } from '../database/database.providers';
import {
  scimUsers,
  tenantMemberships,
  users,
} from '../database/schema/core-schema';
import { TenantDbService } from '../database/tenant-db.service';
import { userGroupMember } from '../groups/group.schema';
import { MembershipsService } from '../tenants/memberships.service';
import { UsersService } from '../users/users.service';
import {
  parseFilter,
  parsePage,
  type ScimUserInput,
} from './domain/scim-request';
import type { ScimCaller } from './scim-token.service';

const FILTERS = ['userName', 'externalId', 'id'] as const;

/**
 * People as the directory sees them. An account can belong to several companies, so nothing here
 * changes the account: only this company's membership and what its directory says.
 */
@Injectable()
export class ScimUsersService {
  constructor(
    @Inject(CORE_DB) private readonly db: CoreDb,
    private readonly users: UsersService,
    private readonly memberships: MembershipsService,
    private readonly invites: InvitesService,
    private readonly tenantDb: TenantDbService,
    private readonly audit: AuditLogService,
  ) {}

  async list(caller: ScimCaller, query: Record<string, unknown>) {
    const filter = parseFilter(query.filter, FILTERS);
    const page = parsePage(query, scimLimits().pageSize);
    let condition: SQL | undefined;
    if (filter?.attribute === 'userName')
      condition = eq(users.email, filter.value.toLowerCase());
    if (filter?.attribute === 'externalId')
      condition = eq(scimUsers.externalId, filter.value);
    if (filter?.attribute === 'id')
      condition = isUUID(filter.value)
        ? eq(users.id, filter.value)
        : sql`false`;
    const rows = await this.query(caller, condition)
      .orderBy(asc(users.email))
      .limit(page.count)
      .offset(page.startIndex - 1);
    const all = await this.query(caller, condition);
    return {
      schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'],
      totalResults: all.length,
      startIndex: page.startIndex,
      itemsPerPage: rows.length,
      Resources: rows.map((r) => this.resource(r)),
    };
  }

  async get(caller: ScimCaller, id: string) {
    return this.resource(await this.find(caller, id));
  }

  /** A new person is invited as a member: nobody gets into a company without accepting. */
  async create(caller: ScimCaller, input: ScimUserInput) {
    if (!input.userName || !isEmail(input.userName))
      throw new BadRequestException('userName must be an email address');
    const existing = await this.users.findByEmail(input.userName);
    if (existing) {
      const [known] = await this.query(caller, eq(users.id, existing.id));
      if (known) throw new ConflictException('That person is already here');
    }
    // Inviting first: it refuses a domain the company does not allow before any account is made.
    const id =
      input.active === false
        ? (await this.users.findOrCreateByEmail(input.userName)).id
        : (await this.invite(caller, input.userName)).userId;
    await this.describe(caller, id, input);
    await this.record(caller, 'scim.user_created', id);
    return this.get(caller, id);
  }

  async update(caller: ScimCaller, id: string, input: ScimUserInput) {
    const person = await this.find(caller, id);
    if (input.userName && input.userName !== person.email.toLowerCase())
      throw new BadRequestException({
        message: 'userName cannot be changed',
        scimType: 'mutability',
      });
    await this.describe(caller, id, input);
    if (input.active === false) await this.deactivate(caller, id);
    if (input.active === true && !person.role)
      await this.activate(caller, person);
    return this.get(caller, id);
  }

  /** Takes the person out of this company; their account stays. */
  async remove(caller: ScimCaller, id: string) {
    await this.find(caller, id);
    await this.deactivate(caller, id);
    await this.db
      .delete(scimUsers)
      .where(
        and(eq(scimUsers.tenantId, caller.tenantId), eq(scimUsers.userId, id)),
      );
    await this.tenantDb.withTenantDb(caller, (db) =>
      db.delete(userGroupMember).where(eq(userGroupMember.userId, id)),
    );
    await this.record(caller, 'scim.user_removed', id);
  }

  private async deactivate(caller: ScimCaller, id: string) {
    const membership = await this.memberships.getMembership(
      caller.tenantId,
      id,
    );
    if (!membership) return;
    const saved = {
      savedRole: membership.role,
      savedRoleKey: membership.roleKey,
      savedStatus: membership.status,
    };
    // First, so a refused removal of the last owner leaves nothing behind; it also clears what was saved.
    await this.memberships.removeMember(caller.tenantId, id);
    await this.db
      .insert(scimUsers)
      .values({ tenantId: caller.tenantId, userId: id, ...saved })
      .onConflictDoUpdate({
        target: [scimUsers.tenantId, scimUsers.userId],
        set: saved,
      });
    await this.record(caller, 'scim.user_deactivated', id);
  }

  private async activate(
    caller: ScimCaller,
    person: Awaited<ReturnType<ScimUsersService['find']>>,
  ) {
    // Someone who never accepted is invited again: their old invite was withdrawn with them.
    if (person.savedRole && person.savedStatus === 'active')
      await this.memberships.createMembership({
        tenantId: caller.tenantId,
        userId: person.id,
        role: person.savedRole,
        roleKey: person.savedRoleKey ?? person.savedRole,
        status: 'active',
      });
    else await this.invite(caller, person.email);
    await this.record(caller, 'scim.user_activated', person.id);
  }

  private invite(caller: ScimCaller, email: string) {
    // The link is never handed to the directory; an administrator invites again to get one.
    return this.invites.createInvite(
      caller.tenantId,
      caller.actorId,
      email,
      'member',
    );
  }

  private async describe(
    caller: ScimCaller,
    userId: string,
    input: ScimUserInput,
  ) {
    const set = {
      ...(input.externalId !== undefined && { externalId: input.externalId }),
      ...(input.displayName !== undefined && {
        displayName: input.displayName,
      }),
    };
    const insert = this.db
      .insert(scimUsers)
      .values({ tenantId: caller.tenantId, userId, ...set });
    await (Object.keys(set).length
      ? insert.onConflictDoUpdate({
          target: [scimUsers.tenantId, scimUsers.userId],
          set,
        })
      : insert.onConflictDoNothing());
  }

  /** This company's members, and those its directory has switched off. */
  private query(caller: ScimCaller, condition?: SQL) {
    return this.db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: tenantMemberships.role,
        displayName: scimUsers.displayName,
        externalId: scimUsers.externalId,
        savedRole: scimUsers.savedRole,
        savedRoleKey: scimUsers.savedRoleKey,
        savedStatus: scimUsers.savedStatus,
      })
      .from(users)
      .leftJoin(
        tenantMemberships,
        and(
          eq(tenantMemberships.userId, users.id),
          eq(tenantMemberships.tenantId, caller.tenantId),
        ),
      )
      .leftJoin(
        scimUsers,
        and(
          eq(scimUsers.userId, users.id),
          eq(scimUsers.tenantId, caller.tenantId),
        ),
      )
      .where(
        and(
          or(isNotNull(tenantMemberships.id), isNotNull(scimUsers.userId)),
          condition,
        ),
      )
      .$dynamic();
  }

  private async find(caller: ScimCaller, id: string) {
    const [row] = isUUID(id) ? await this.query(caller, eq(users.id, id)) : [];
    if (!row) throw new NotFoundException('User not found');
    return row;
  }

  private resource(row: {
    id: string;
    email: string;
    fullName: string | null;
    role: string | null;
    displayName: string | null;
    externalId: string | null;
  }) {
    const name = row.displayName ?? row.fullName ?? undefined;
    return {
      schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'],
      id: row.id,
      externalId: row.externalId ?? undefined,
      userName: row.email,
      displayName: name,
      name: name ? { formatted: name } : undefined,
      emails: [{ value: row.email, primary: true }],
      active: row.role !== null,
      meta: { resourceType: 'User' },
    };
  }

  private record(caller: ScimCaller, action: string, userId: string) {
    return this.audit.log({
      tenantId: caller.tenantId,
      userId: caller.actorId,
      action,
      entity: 'users',
      entityId: userId,
    });
  }
}
