import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { CORE_DB, type CoreDb } from '../../core/database/database.providers';
import {
  refreshTokens,
  scimUsers,
  tenantMemberships,
  users,
} from '../../core/database/schema/core-schema';
import { employee } from '../employees/entities/employee';

/**
 * Tasks are assigned to employees, while the signed-in actor is a platform user. The two records share no id, so
 * they are matched on email address.
 */
@Injectable()
export class TaskPeopleService {
  constructor(@Inject(CORE_DB) private readonly coreDb: CoreDb) {}

  /** Pass `db` from inside a tenant scope: waiting there for a second connection can stop the whole API. */
  async userNames(
    ids: (string | null)[],
    db: NodePgDatabase | CoreDb = this.coreDb,
  ): Promise<Map<string, string>> {
    const wanted = Array.from(new Set(ids.filter((id): id is string => !!id)));
    if (!wanted.length) return new Map();
    const rows = await (db as NodePgDatabase)
      .select({ id: users.id, name: users.fullName, email: users.email })
      .from(users)
      .where(inArray(users.id, wanted));
    return new Map(rows.map((row) => [row.id, row.name || row.email]));
  }

  async userEmail(userId: string): Promise<string | null> {
    const [row] = await this.coreDb
      .select({ email: users.email })
      .from(users)
      .where(inArray(users.id, [userId]));
    return row?.email.toLowerCase() ?? null;
  }

  /** Where to tell someone something: nowhere once they no longer belong to this company. */
  async memberEmail(tenantId: string, userId: string): Promise<string | null> {
    const [row] = await this.coreDb
      .select({ email: users.email })
      .from(users)
      .leftJoin(
        tenantMemberships,
        and(
          eq(tenantMemberships.userId, users.id),
          eq(tenantMemberships.tenantId, tenantId),
          eq(tenantMemberships.status, 'active'),
        ),
      )
      .where(
        and(
          eq(users.id, userId),
          or(isNotNull(tenantMemberships.id), eq(users.isSuperAdmin, true)),
        ),
      );
    return row?.email.toLowerCase() ?? null;
  }

  /**
   * Addresses of people who had a way into this company and have no membership now. An employee record can
   * outlast that, and they are not to be told about its tasks.
   */
  async departed(tenantId: string, emails: string[]): Promise<Set<string>> {
    if (!emails.length) return new Set();
    const rows = await this.coreDb
      .select({ email: users.email })
      .from(users)
      .leftJoin(
        tenantMemberships,
        and(
          eq(tenantMemberships.userId, users.id),
          eq(tenantMemberships.tenantId, tenantId),
        ),
      )
      .where(
        and(
          inArray(sql`lower(${users.email})`, emails),
          isNull(tenantMemberships.id),
          eq(users.isSuperAdmin, false),
          or(
            exists(
              this.coreDb
                .select({ one: sql`1` })
                .from(scimUsers)
                .where(
                  and(
                    eq(scimUsers.tenantId, tenantId),
                    eq(scimUsers.userId, users.id),
                  ),
                ),
            ),
            // Signed in here before being removed by hand.
            exists(
              this.coreDb
                .select({ one: sql`1` })
                .from(refreshTokens)
                .where(
                  and(
                    eq(refreshTokens.tenantId, tenantId),
                    eq(refreshTokens.userId, users.id),
                    isNull(refreshTokens.impersonatedBy),
                  ),
                ),
            ),
          ),
        ),
      );
    return new Set(rows.map((r) => r.email.toLowerCase()));
  }

  /**
   * The members of this tenant behind these addresses, keyed by lower-cased address. Someone only invited so far
   * is not one yet, and an account belonging to another company is not one at all.
   */
  async userIdsByEmail(
    tenantId: string,
    emails: string[],
  ): Promise<Map<string, string>> {
    if (!emails.length) return new Map();
    const rows = await this.coreDb
      .select({ id: users.id, email: users.email })
      .from(users)
      .innerJoin(tenantMemberships, eq(tenantMemberships.userId, users.id))
      .where(
        and(
          eq(tenantMemberships.tenantId, tenantId),
          ne(tenantMemberships.status, 'invited'),
          inArray(sql`lower(${users.email})`, emails),
        ),
      );
    return new Map(rows.map((r) => [r.email.toLowerCase(), r.id]));
  }

  /** Tasks can be on without Employees, and then there is no table to look in. */
  private async hasEmployees(db: NodePgDatabase): Promise<boolean> {
    const found = await db.execute(
      sql`select to_regclass(quote_ident(current_schema()) || '.employees') is not null as found`,
    );
    return !!found.rows[0]?.found;
  }

  /** The company's owners and admins, who see every project. */
  async adminUserIds(tenantId: string): Promise<string[]> {
    const rows = await this.coreDb
      .select({ id: tenantMemberships.userId })
      .from(tenantMemberships)
      .where(
        and(
          eq(tenantMemberships.tenantId, tenantId),
          inArray(tenantMemberships.role, ['owner', 'admin']),
        ),
      );
    return rows.map((r) => r.id);
  }

  async employeeIdFor(
    db: NodePgDatabase,
    userId: string,
  ): Promise<string | null> {
    if (!(await this.hasEmployees(db))) return null;
    // On the caller's own connection: asking the pool for a second one while holding the first lets a handful of
    // simultaneous requests take every connection and wait for each other for ever.
    const [row] = await db
      .select({ id: employee.id })
      .from(employee)
      .innerJoin(users, sql`lower(${users.email}) = lower(${employee.email})`)
      .where(eq(users.id, userId))
      .limit(1);
    return row?.id ?? null;
  }

  /** Everyone who can be assigned; nobody where Employees is off. */
  async allEmployees(db: NodePgDatabase) {
    if (!(await this.hasEmployees(db))) return [];
    return db
      .select({ id: employee.id, email: employee.email, name: employee.name })
      .from(employee);
  }

  async employeeEmails(db: NodePgDatabase, ids: string[]): Promise<string[]> {
    if (!ids.length || !(await this.hasEmployees(db))) return [];
    const rows = await db
      .select({ email: employee.email })
      .from(employee)
      .where(inArray(employee.id, ids));
    return rows.map((row) => row.email.toLowerCase());
  }
}
