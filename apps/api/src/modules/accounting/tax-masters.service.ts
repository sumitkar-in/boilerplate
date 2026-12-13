import { Injectable } from '@nestjs/common';
import { TenantCrudService } from '../../core/common/crud/tenant-crud.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { UQC_IN } from './rules/presets/uqc-in';
import { acTaxCode } from './entities/tax-code';
import { acHsnCode, acUqc } from './entities/tax-master';

@Injectable()
export class HsnCodesService extends TenantCrudService<typeof acHsnCode> {
  constructor(tenantDb: TenantDbService) {
    super(tenantDb, acHsnCode, 'HSN or SAC code', {
      fields: {
        kind: acHsnCode.kind,
        code: acHsnCode.code,
        description: acHsnCode.description,
        isActive: acHsnCode.isActive,
        createdAt: acHsnCode.createdAt,
      },
      searchFields: ['code', 'description'],
      defaultSort: { field: 'code', direction: 'asc' },
    });
  }

  /** Tax codes by code and id, for the CSV to name a tax code the way people do. */
  async taxCodeRefs(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.select({ id: acTaxCode.id, code: acTaxCode.code }).from(acTaxCode),
    );
  }

  /** The row of a kind and code, for the CSV import to skip what already exists. */
  async findByKindCode(tenant: TenantContext, kind: string, code: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db.select().from(acHsnCode);
      return rows.find((r) => r.kind === kind && r.code === code);
    });
  }
}

@Injectable()
export class UqcService extends TenantCrudService<typeof acUqc> {
  constructor(tenantDb: TenantDbService) {
    super(tenantDb, acUqc, 'Unit quantity code', {
      fields: {
        code: acUqc.code,
        name: acUqc.name,
        isActive: acUqc.isActive,
        createdAt: acUqc.createdAt,
      },
      searchFields: ['code', 'name'],
      defaultSort: { field: 'code', direction: 'asc' },
    });
  }

  async findByCode(tenant: TenantContext, code: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db.select().from(acUqc);
      return rows.find((r) => r.code === code);
    });
  }

  /** Adds the preset's units that are missing; safe to repeat. The preset is a planning default. */
  async installPreset(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const have = new Set((await db.select().from(acUqc)).map((r) => r.code));
      const missing = UQC_IN.data.units.filter((u) => !have.has(u.code));
      if (missing.length > 0) await db.insert(acUqc).values(missing);
      return {
        created: missing.length,
        existing: UQC_IN.data.units.length - missing.length,
        verified: UQC_IN.verified,
      };
    });
  }
}
