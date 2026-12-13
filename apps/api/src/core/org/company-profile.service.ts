import { BadRequestException, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { AuditLogService } from '../common/audit-log.service';
import { TenantDbService } from '../database/tenant-db.service';
import { companyProfile } from '../database/schema/tenant-schema';
import type { TenantContext } from '../tenants/tenant-context';
import { CompanyProfileError, validateProfile } from './domain/company-profile';
import type { UpdateCompanyProfileDto } from './dto/company-profile.dto';

type Row = typeof companyProfile.$inferSelect;

const clean = (v: string | null | undefined) => v?.trim() || null;
const upper = (v: string | null | undefined) => clean(v)?.toUpperCase() ?? null;

/** The company behind the tenant: one row, replaced as a whole on save. */
@Injectable()
export class CompanyProfileService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly audit: AuditLogService,
  ) {}

  /** The saved profile, or the defaults when nothing has been saved yet. */
  async get(tenant: TenantContext): Promise<Row> {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db.select().from(companyProfile);
      return row ?? (await db.insert(companyProfile).values({}).returning())[0];
    });
  }

  async update(tenant: TenantContext, dto: UpdateCompanyProfileDto) {
    const values = {
      companyCode: upper(dto.companyCode),
      companyType: dto.companyType ?? null,
      booksType: dto.booksType ?? 'accounts_with_inventory',
      formationDate: dto.formationDate ?? null,
      isActive: dto.isActive ?? true,
      branchAccounting: dto.branchAccounting ?? false,
      address: clean(dto.address),
      city: clean(dto.city),
      gstStateCode: dto.gstStateCode ?? null,
      pinCode: clean(dto.pinCode),
      phone: clean(dto.phone),
      email: clean(dto.email)?.toLowerCase() ?? null,
      panNumber: upper(dto.panNumber),
      cinApplicable: dto.cinApplicable ?? false,
      cinNumber: upper(dto.cinNumber),
      tdsApplicable: dto.tdsApplicable ?? false,
      tdsNumber: upper(dto.tdsNumber),
      udyamRegistered: dto.udyamRegistered ?? false,
      udyamNumber: upper(dto.udyamNumber),
      startupIndiaRegistered: dto.startupIndiaRegistered ?? false,
      startupIndiaNumber: upper(dto.startupIndiaNumber),
      gstRegistered: dto.gstRegistered ?? false,
      gstNumber: upper(dto.gstNumber),
      gstRegistrationDate: dto.gstRegistrationDate ?? null,
    };
    if (!values.udyamRegistered && values.udyamNumber)
      throw new BadRequestException(
        'Turn on "Udyam registered" to keep a Udyam number',
      );
    if (!values.startupIndiaRegistered && values.startupIndiaNumber)
      throw new BadRequestException(
        'Turn on "Startup India registered" to keep a number',
      );
    try {
      validateProfile({
        ...values,
        today: new Date().toISOString().slice(0, 10),
      });
    } catch (e) {
      if (e instanceof CompanyProfileError)
        throw new BadRequestException(e.message);
      throw e;
    }
    const row = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const set = {
        ...values,
        updatedBy: tenant.userId,
        updatedAt: new Date(),
      };
      const [updated] = await db
        .update(companyProfile)
        .set(set)
        .where(eq(companyProfile.id, true))
        .returning();
      if (updated) return updated;
      return (await db.insert(companyProfile).values(set).returning())[0];
    });
    // The registration numbers are business identifiers, not personal data, but only their presence is logged.
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'org.company.updated',
      metadata: {
        gstRegistered: row.gstRegistered,
        tdsApplicable: row.tdsApplicable,
        cinApplicable: row.cinApplicable,
        branchAccounting: row.branchAccounting,
        isActive: row.isActive,
      },
    });
    return row;
  }
}
