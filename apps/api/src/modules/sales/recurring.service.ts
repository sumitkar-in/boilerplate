import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, lte } from 'drizzle-orm';
import { ORG_BRANCH_ACCESS_BYPASS } from '@boilerplate/contracts';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService, inScope } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { BillsService } from '../retail';
import { StockService } from '../inventory';
import { runDate } from './domain/schedule';
import type { RecurringDto } from './dto/sales.dto';
import { salesRecurring } from './entities/sales';
import { PricingService } from './pricing.service';

/** The most missed runs one pass raises for a schedule; the rest follow on the next pass. */
const CATCH_UP = 12;

export type SweepTenant = { id: string; slug: string; schemaName: string };

/** Recurring invoices: the same lines billed on credit to a customer, on a schedule. */
@Injectable()
export class RecurringService {
  private readonly logger = new Logger(RecurringService.name);

  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly pricing: PricingService,
    private readonly bills: BillsService,
    private readonly stock: StockService,
  ) {}

  async list(tenant: TenantContext) {
    const scope = await this.access.scope(tenant);
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(salesRecurring).orderBy(desc(salesRecurring.createdAt)),
    );
    return rows.filter((r) => inScope(scope, r.branchId));
  }

  async create(tenant: TenantContext, dto: RecurringDto) {
    await this.access.assertCanPost(tenant, dto.branchId);
    if (dto.endDate && dto.endDate < dto.startDate)
      throw new BadRequestException('The schedule cannot end before it starts');
    const facts = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.stock.itemFacts(
        db,
        dto.lines.map((l) => l.itemId),
      ),
    );
    const tracked = [...facts.values()].find((f) => f.tracking !== 'none');
    if (tracked)
      throw new BadRequestException(
        `${tracked.name} is tracked by lot: bill it by hand`,
      );
    // Pricing checks the lines and settles each tax code, so every run bills the same thing.
    const priced = await this.pricing.price(tenant, 'quotation', {
      ...dto,
      documentDate: dto.startDate,
    });
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(salesRecurring)
        .values({
          name: dto.name,
          partyId: dto.partyId,
          branchId: dto.branchId,
          frequency: dto.frequency,
          startDate: dto.startDate,
          nextDate: dto.startDate,
          endDate: dto.endDate,
          lines: priced.lines,
          priceInclusive: priced.priceInclusive,
          createdBy: tenant.userId,
        })
        .returning(),
    );
    return row;
  }

  async setActive(tenant: TenantContext, id: string, isActive: boolean) {
    const found = (await this.list(tenant)).find((r) => r.id === id);
    assertFound(found, 'Schedule');
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(salesRecurring)
        .set({ isActive, lastError: null })
        .where(eq(salesRecurring.id, id))
        .returning(),
    );
    return row;
  }

  /** Raises every invoice due by `today`. One schedule that fails records why and does not stop the others. */
  async runDue(tenant: SweepTenant, today: string) {
    const system = this.systemContext(tenant);
    const due = await this.tenantDb.withTenantDb(system, (db) =>
      db
        .select()
        .from(salesRecurring)
        .where(
          and(
            eq(salesRecurring.isActive, true),
            lte(salesRecurring.nextDate, today),
          ),
        ),
    );
    let raised = 0;
    for (const schedule of due) {
      let { nextDate, runs } = schedule;
      const actor = { ...system, userId: schedule.createdBy };
      try {
        for (let n = 0; n < CATCH_UP && nextDate <= today; n += 1) {
          if (schedule.endDate && nextDate > schedule.endDate) break;
          // The key is the schedule and the date, so a repeated run finds the bill already made.
          const bill = await this.bills.create(
            actor,
            {
              billDate: nextDate,
              partyId: schedule.partyId,
              branchId: schedule.branchId ?? undefined,
              priceInclusive: schedule.priceInclusive,
              lines: schedule.lines,
              idempotencyKey: `recurring:${schedule.id}:${nextDate}`,
            },
            true,
          );
          runs += 1;
          nextDate = runDate(schedule.startDate, schedule.frequency, runs);
          await this.mark(actor, schedule.id, {
            runs,
            nextDate,
            lastBillId: bill.id,
            lastError: null,
            isActive: !schedule.endDate || nextDate <= schedule.endDate,
          });
          raised += 1;
        }
      } catch (e) {
        const reason = e instanceof Error ? e.message : 'unknown error';
        this.logger.warn(`Recurring invoice ${schedule.id} failed: ${reason}`);
        await this.mark(actor, schedule.id, {
          lastError: reason.slice(0, 500),
        });
      }
    }
    return raised;
  }

  private mark(
    tenant: TenantContext,
    id: string,
    set: Partial<typeof salesRecurring.$inferInsert>,
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.update(salesRecurring).set(set).where(eq(salesRecurring.id, id)),
    );
  }

  private systemContext(tenant: SweepTenant): TenantContext {
    return {
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      schemaName: tenant.schemaName,
      userId: '00000000-0000-0000-0000-000000000000',
      role: 'admin',
      roleKey: 'admin',
      // Each schedule's branch was checked against its author when it was made.
      permissions: new Set([ORG_BRANCH_ACCESS_BYPASS]),
      enabledFeatures: new Set(['retail', 'sales']),
      sessionType: 'tenant',
      isSuperAdmin: false,
    };
  }
}
