import { BadRequestException, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { AuditLogService } from '../../core/common/audit-log.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService, BranchesService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { DefaultsDto, PrintSettingsDto } from './dto/defaults.dto';
import { cashLedgers } from './cash-ledgers';
import { acLedger } from './entities/ledger';
import { acSettings } from './entities/voucher';

const LEDGERS = {
  salesLedgerId: {
    column: 'defaultSalesLedgerId',
    natures: ['income'],
    cash: false,
  },
  purchaseLedgerId: {
    column: 'defaultPurchaseLedgerId',
    natures: ['expense', 'asset'],
    cash: false,
  },
  cashLedgerId: {
    column: 'defaultCashLedgerId',
    natures: ['asset'],
    cash: true,
  },
  bankLedgerId: {
    column: 'defaultBankLedgerId',
    natures: ['asset', 'liability'],
    cash: true,
  },
  cashDifferenceLedgerId: {
    column: 'cashDifferenceLedgerId',
    natures: ['expense', 'income'],
    cash: false,
  },
  badDebtLedgerId: {
    column: 'badDebtLedgerId',
    natures: ['expense'],
    cash: false,
  },
} as const;

export type DocumentDefaults = {
  salesLedgerId: string | null;
  purchaseLedgerId: string | null;
  paidFromLedgerId: string | null;
  branchId: string | null;
};

@Injectable()
export class DefaultsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly branches: BranchesService,
    private readonly access: BranchAccessService,
    private readonly audit: AuditLogService,
  ) {}

  async get(tenant: TenantContext) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(acSettings),
    );
    return {
      salesLedgerId: row?.defaultSalesLedgerId ?? null,
      purchaseLedgerId: row?.defaultPurchaseLedgerId ?? null,
      cashLedgerId: row?.defaultCashLedgerId ?? null,
      bankLedgerId: row?.defaultBankLedgerId ?? null,
      branchId: row?.defaultBranchId ?? null,
      badDebtLedgerId: row?.badDebtLedgerId ?? null,
      cashDifferenceLedgerId: row?.cashDifferenceLedgerId ?? null,
      blockNegativeCash: row?.blockNegativeCash ?? false,
      print: {
        title: row?.printTitle ?? null,
        footer: row?.printFooter ?? null,
        terms: row?.printTerms ?? null,
      },
    };
  }

  /** What the cash and bank choices offer. */
  cashChoices(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) => cashLedgers(db));
  }

  async put(tenant: TenantContext, dto: DefaultsDto) {
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      const values: Partial<typeof acSettings.$inferInsert> = {};
      for (const [field, rule] of Object.entries(LEDGERS)) {
        const id = dto[field as keyof typeof LEDGERS];
        if (id === undefined) continue;
        if (id !== null) await this.assertLedger(db, id, rule);
        values[rule.column] = id;
      }
      if (dto.branchId !== undefined) {
        if (dto.branchId) await this.branches.assertUsable(db, [dto.branchId]);
        values.defaultBranchId = dto.branchId;
      }
      if (dto.blockNegativeCash !== undefined)
        values.blockNegativeCash = dto.blockNegativeCash;
      if (Object.keys(values).length)
        await db.update(acSettings).set(values).where(eq(acSettings.id, true));
    });
    await this.record(tenant, 'accounting.settings.defaults', Object.keys(dto));
    return this.get(tenant);
  }

  async putPrint(tenant: TenantContext, dto: PrintSettingsDto) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(acSettings)
        .set({
          printTitle: dto.title?.trim() || null,
          printFooter: dto.footer?.trim() || null,
          printTerms: dto.terms?.trim() || null,
        })
        .where(eq(acSettings.id, true)),
    );
    await this.record(tenant, 'accounting.settings.print', Object.keys(dto));
    return this.get(tenant);
  }

  /** What a document that names no account or branch falls back to, for this caller. */
  async forDocument(tenant: TenantContext): Promise<DocumentDefaults> {
    const d = await this.get(tenant);
    const scope = await this.access.scope(tenant);
    // A default the caller is not allowed to post to is not forced on them.
    const branchId =
      d.branchId && (scope === null || [...scope].includes(d.branchId))
        ? d.branchId
        : null;
    return {
      salesLedgerId: d.salesLedgerId,
      purchaseLedgerId: d.purchaseLedgerId,
      paidFromLedgerId: d.cashLedgerId ?? d.bankLedgerId,
      branchId,
    };
  }

  private async assertLedger(
    db: NodePgDatabase,
    id: string,
    rule: (typeof LEDGERS)[keyof typeof LEDGERS],
  ) {
    const [ledger] = await db
      .select()
      .from(acLedger)
      .where(eq(acLedger.id, id));
    if (!ledger?.isActive)
      throw new BadRequestException('Choose an active ledger');
    if (!(rule.natures as readonly string[]).includes(ledger.nature))
      throw new BadRequestException(
        `"${ledger.name}" is not a ${rule.natures.join(' or ')} ledger`,
      );
    if (rule.cash && !(await cashLedgers(db)).some((c) => c.id === id))
      throw new BadRequestException(
        `"${ledger.name}" is not a cash or bank ledger`,
      );
  }

  private record(tenant: TenantContext, action: string, fields: string[]) {
    return this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action,
      metadata: { fields },
    });
  }
}
