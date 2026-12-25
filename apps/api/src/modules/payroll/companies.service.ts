import { ConflictException, Injectable } from '@nestjs/common';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { LegalEntitiesService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { MAIN_COMPANY } from './domain/companies';
import { prCompanyTax } from './entities/challan';
import { PayrollSettingsService } from './payroll-settings.service';

/** The further companies of the tenant, with the tax numbers payroll needs from each. */
@Injectable()
export class PayrollCompaniesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly entities: LegalEntitiesService,
    private readonly settings: PayrollSettingsService,
  ) {}

  async list(tenant: TenantContext) {
    const all = await this.entities.all(tenant);
    const tans = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(prCompanyTax),
    );
    const tan = new Map(tans.map((t) => [t.entityId, t.tan]));
    return all.map((e) => ({
      id: e.id,
      name: e.name,
      pan: e.panNumber,
      tan: tan.get(e.id) ?? null,
    }));
  }

  async setTan(tenant: TenantContext, entityId: string, tan: string) {
    await this.entities.assertUsableEntity(tenant, entityId);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(prCompanyTax)
        .values({ entityId, tan })
        .onConflictDoUpdate({ target: prCompanyTax.entityId, set: { tan } }),
    );
    return { ok: true };
  }

  /** The numbers a company files under; refused until both are recorded. */
  async numbersOf(tenant: TenantContext, company: string) {
    const found =
      company === MAIN_COMPANY
        ? await this.tenantDb
            .withTenantDb(tenant, (db) => this.settings.read(db))
            .then((s) => ({ tan: s.employerTan, pan: s.employerPan }))
        : (await this.list(tenant)).find((c) => c.id === company);
    if (!found?.tan || !found.pan)
      throw new ConflictException(
        company === MAIN_COMPANY
          ? "Record the employer's TAN and PAN in payroll settings"
          : "Record that company's TAN and PAN",
      );
    return { tan: found.tan, pan: found.pan };
  }
}
