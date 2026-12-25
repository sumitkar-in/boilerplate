import { Injectable } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { Calendar } from './domain/leave-days';

/** Dates that differ from the company calendar for one person: true is a day off, false a working day. */
export type DayOffResolver = (
  db: NodePgDatabase,
  employeeId: string,
  from: string,
  to: string,
) => Promise<Map<string, boolean>>;

/**
 * Lets another module say when someone's own plan differs from the company calendar, without Leave knowing about
 * it. A resolver runs inside the caller's transaction and only for tenants that have its feature.
 */
@Injectable()
export class DayOffRegistry {
  private readonly resolvers = new Map<string, DayOffResolver>();

  register(featureKey: string, resolver: DayOffResolver) {
    this.resolvers.set(featureKey, resolver);
  }

  async calendarFor(
    db: NodePgDatabase,
    tenant: TenantContext,
    base: Calendar,
    employeeId: string,
    from: string,
    to: string,
  ): Promise<Calendar> {
    const overrides = new Map<string, boolean>();
    // Leave's own claimed holidays are applied last, so a rostered shift does not undo one.
    const ordered = [...this.resolvers].sort(
      ([a], [b]) => Number(a === 'leave') - Number(b === 'leave'),
    );
    for (const [feature, resolve] of ordered)
      if (tenant.enabledFeatures?.has(feature))
        for (const [date, off] of await resolve(db, employeeId, from, to))
          overrides.set(date, off);
    return overrides.size ? { ...base, overrides } : base;
  }
}
