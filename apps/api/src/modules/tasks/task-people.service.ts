import { Inject, Injectable } from '@nestjs/common';
import { inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { CORE_DB, type CoreDb } from '../../core/database/database.providers';
import { users } from '../../core/database/schema/core-schema';
import { employee } from '../employees/entities/employee';

/**
 * Tasks are assigned to employees, while the signed-in actor is a platform user. The two records share no id, so
 * they are matched on email address.
 */
@Injectable()
export class TaskPeopleService {
  constructor(@Inject(CORE_DB) private readonly coreDb: CoreDb) {}

  async userNames(ids: (string | null)[]): Promise<Map<string, string>> {
    const wanted = Array.from(new Set(ids.filter((id): id is string => !!id)));
    if (!wanted.length) return new Map();
    const rows = await this.coreDb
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

  async employeeIdFor(
    db: NodePgDatabase,
    userId: string,
  ): Promise<string | null> {
    const email = await this.userEmail(userId);
    if (!email) return null;
    const [row] = await db
      .select({ id: employee.id })
      .from(employee)
      .where(sql`lower(${employee.email}) = ${email}`)
      .limit(1);
    return row?.id ?? null;
  }

  async employeeEmails(db: NodePgDatabase, ids: string[]): Promise<string[]> {
    if (!ids.length) return [];
    const rows = await db
      .select({ email: employee.email })
      .from(employee)
      .where(inArray(employee.id, ids));
    return rows.map((row) => row.email.toLowerCase());
  }
}
