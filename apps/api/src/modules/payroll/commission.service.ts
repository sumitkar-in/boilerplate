import { randomUUID } from 'node:crypto';
import { ConflictException, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { currency, money, mul, Rational, round } from '../../core/money';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { SalesFactsService, type SaleFact } from '../retail';
import { AdjustmentsService } from './adjustments.service';
import type { CommissionDto } from './dto/claim.dto';
import { prCommissionItem } from './entities/claim';
import { PayrollSettingsService } from './payroll-settings.service';
import { PayrollRulesService } from './rules.service';

const BP = 10_000n;

type Item = SaleFact & { amountMinor: bigint };
type Due = {
  employeeId: string;
  currency: string;
  baseMinor: bigint;
  amountMinor: bigint;
  items: Item[];
};

/**
 * Commission on retail sales before tax, less returns, each sale at the rate in force when it was made
 * (and a return at the rate of the sale it undoes) and counted once. A person whose returns outweigh their new sales is owed nothing yet: those documents stay
 * uncounted and reduce the next calculation.
 */
@Injectable()
export class CommissionService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly sales: SalesFactsService,
    private readonly settings: PayrollSettingsService,
    private readonly rules: PayrollRulesService,
    private readonly adjustments: AdjustmentsService,
    private readonly employees: EmployeesService,
  ) {}

  async preview(tenant: TenantContext, upTo: string) {
    const facts = await this.facts(tenant, upTo);
    const due = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.calculate(db, facts),
    );
    const names = await this.employees.namesOf(
      tenant,
      due.map((d) => d.employeeId),
    );
    return due.map((d) => ({
      employeeId: d.employeeId,
      employeeName: names.get(d.employeeId) ?? '',
      currency: d.currency,
      documents: d.items.length,
      baseMinor: d.baseMinor.toString(),
      amountMinor: d.amountMinor.toString(),
    }));
  }

  async create(tenant: TenantContext, dto: CommissionDto) {
    const facts = await this.facts(tenant, dto.upTo);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(current_schema() || ':commission'))`,
        );
        const { netPayableLedgerId } = await this.settings.read(tx);
        if (!netPayableLedgerId)
          throw new ConflictException(
            'Set the net salary payable ledger in payroll settings first',
          );
        const batch = randomUUID();
        const due = (await this.calculate(tx, facts)).filter(
          (d) => d.amountMinor > 0n,
        );
        for (const d of due) {
          await tx.insert(prCommissionItem).values(
            d.items.map((i) => ({
              ref: i.ref,
              employeeId: d.employeeId,
              batchId: batch,
              baseMinor: i.netMinor,
              amountMinor: i.amountMinor,
              currency: d.currency,
            })),
          );
          await this.adjustments.createIn(tx, {
            employeeId: d.employeeId,
            kind: 'commission',
            amountMinor: d.amountMinor,
            currency: currency(d.currency),
            reason: `Commission on sales up to ${dto.upTo}`,
            month: dto.month,
            expenseLedgerId: dto.expenseLedgerId,
            payableLedgerId: netPayableLedgerId,
            source: 'commission',
            sourceId: `${batch}:${d.employeeId}:${d.currency}`,
            createdBy: tenant.userId,
          });
        }
        return { created: due.length };
      }),
    );
  }

  private facts(tenant: TenantContext, upTo: string) {
    if (!tenant.enabledFeatures.has('retail'))
      throw new ConflictException('Commission is worked out from Retail sales');
    return this.sales.upTo(tenant, upTo);
  }

  private async calculate(db: NodePgDatabase, facts: SaleFact[]) {
    const s = await this.settings.read(db);
    const counted = new Set(
      (
        await db.select({ ref: prCommissionItem.ref }).from(prCommissionItem)
      ).map((r) => r.ref),
    );
    const rates = new Map<string, number | undefined>();
    const people = new Map<string, Due>();
    for (const fact of facts.filter((f) => !counted.has(f.ref))) {
      if (!rates.has(fact.saleDate)) {
        const { rules } = await this.rules.inForce(
          db,
          s.rulePack,
          fact.saleDate,
          s.ptState,
        );
        rates.set(fact.saleDate, rules.commission?.rateBp);
      }
      const rate = rates.get(fact.saleDate);
      // A sale from before there was a rate earns nothing, and neither does taking it back.
      if (rate === undefined) continue;
      const amountMinor = round(
        mul(
          money(fact.netMinor, currency(fact.currency)),
          new Rational(BigInt(rate), BP),
        ),
        s.roundingMode,
      ).minor;
      const key = `${fact.salespersonId}:${fact.currency}`;
      const due = people.get(key) ?? {
        employeeId: fact.salespersonId,
        currency: fact.currency,
        baseMinor: 0n,
        amountMinor: 0n,
        items: [],
      };
      due.baseMinor += fact.netMinor;
      due.amountMinor += amountMinor;
      due.items.push({ ...fact, amountMinor });
      people.set(key, due);
    }
    return [...people.values()];
  }
}
