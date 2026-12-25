import { BadRequestException, Injectable } from '@nestjs/common';
import { and, eq, isNotNull, lte } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { retailBill, retailReturn } from './entities/retail';

export type SaleFact = {
  /** Unique per document, so whoever counts it can count it once. */
  ref: string;
  salespersonId: string;
  date: string;
  /** The day of the sale itself: goods taken back are worked at what that sale earned. */
  saleDate: string;
  currency: string;
  /** Before tax; negative for goods taken back. */
  netMinor: bigint;
};

/** What other modules may know about sales made by a person. */
@Injectable()
export class SalesFactsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
  ) {}

  /** Names for the counter's salesperson box. */
  async salespeople(tenant: TenantContext) {
    if (!tenant.enabledFeatures.has('employees')) return [];
    const people = await this.employees.matching(tenant, {});
    const names = await this.employees.namesOf(
      tenant,
      people.map((p) => p.id),
    );
    return [...names]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async assertSalesperson(tenant: TenantContext, id: string) {
    const found = (await this.salespeople(tenant)).some((p) => p.id === id);
    if (!found) throw new BadRequestException('No such salesperson');
  }

  /** Every posted sale with a salesperson up to a day, and every return against one. */
  async upTo(tenant: TenantContext, date: string): Promise<SaleFact[]> {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const bills = await db
        .select()
        .from(retailBill)
        .where(
          and(
            isNotNull(retailBill.salespersonId),
            lte(retailBill.billDate, date),
          ),
        );
      const facts: SaleFact[] = [];
      for (const b of bills) {
        const base = {
          salespersonId: b.salespersonId!,
          saleDate: b.billDate,
          currency: b.currency,
        };
        facts.push({
          ...base,
          ref: `bill:${b.id}`,
          date: b.billDate,
          netMinor: b.subtotalMinor,
        });
        // A bill returned whole has no return document of its own.
        if (b.status === 'returned' && b.returnedOn && b.returnedOn <= date)
          facts.push({
            ...base,
            ref: `bill-return:${b.id}`,
            date: b.returnedOn,
            netMinor: -b.subtotalMinor,
          });
      }
      const returns = await db
        .select({
          back: retailReturn,
          by: retailBill.salespersonId,
          soldOn: retailBill.billDate,
        })
        .from(retailReturn)
        .innerJoin(retailBill, eq(retailBill.id, retailReturn.sourceId))
        .where(
          and(
            eq(retailReturn.kind, 'sale'),
            isNotNull(retailBill.salespersonId),
            lte(retailReturn.returnDate, date),
          ),
        );
      for (const { back, by, soldOn } of returns)
        facts.push({
          ref: `return:${back.id}`,
          salespersonId: by!,
          saleDate: soldOn,
          date: back.returnDate,
          currency: back.currency,
          netMinor: -back.subtotalMinor,
        });
      return facts;
    });
  }
}
