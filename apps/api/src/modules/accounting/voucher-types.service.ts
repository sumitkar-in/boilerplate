import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { TenantCrudService } from '../../core/common/crud/tenant-crud.service';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { CreateVoucherTypeDto } from './dto/create-voucher-type.dto';
import type { UpdateVoucherTypeDto } from './dto/update-voucher-type.dto';
import { acSeries } from './entities/series';
import { acVoucherType } from './entities/voucher-type';
import { VOUCHER_TYPES_PRESET } from './rules/presets/voucher-types-default';

const SYSTEM_LOCKED =
  'System voucher types cannot have their code or kind changed, or be deleted';

@Injectable()
export class VoucherTypesService extends TenantCrudService<
  typeof acVoucherType
> {
  constructor(tenantDb: TenantDbService) {
    super(tenantDb, acVoucherType, 'Voucher type', {
      fields: {
        code: acVoucherType.code,
        name: acVoucherType.name,
        kind: acVoucherType.kind,
        isActive: acVoucherType.isActive,
        isSystem: acVoucherType.isSystem,
        createdAt: acVoucherType.createdAt,
      },
      searchFields: ['code', 'name'],
      defaultSort: { field: 'code', direction: 'asc' },
    });
  }

  override createFromDto(tenant: TenantContext, dto: CreateVoucherTypeDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .insert(acVoucherType)
        .values({
          code: dto.code,
          name: dto.name,
          kind: dto.kind,
          isActive: dto.isActive ?? true,
          isSystem: false,
        })
        .returning();
      return row;
    });
  }

  override updateFromDto(
    tenant: TenantContext,
    id: string,
    dto: UpdateVoucherTypeDto,
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(acVoucherType)
          .where(eq(acVoucherType.id, id))
          .for('update');
        if (!current) throw new NotFoundException('Voucher type not found');
        const changesIdentity =
          (dto.code !== undefined &&
            dto.code.toLowerCase() !== current.code.toLowerCase()) ||
          (dto.kind !== undefined && dto.kind !== current.kind);
        if (current.isSystem && changesIdentity)
          throw new ConflictException(SYSTEM_LOCKED);
        if (dto.kind !== undefined && dto.kind !== current.kind) {
          const [used] = await tx
            .select({ id: acSeries.id })
            .from(acSeries)
            .where(eq(acSeries.voucherTypeId, id))
            .limit(1);
          if (used)
            throw new ConflictException(
              'The kind cannot change once the type has series',
            );
        }
        const [row] = await tx
          .update(acVoucherType)
          .set({
            code: dto.code ?? current.code,
            name: dto.name ?? current.name,
            kind: dto.kind ?? current.kind,
            isActive: dto.isActive ?? current.isActive,
            updatedAt: new Date(),
          })
          .where(eq(acVoucherType.id, id))
          .returning();
        return row;
      }),
    );
  }

  override async remove(tenant: TenantContext, id: string) {
    const row = assertFound(await this.getRow(tenant, id), 'Voucher type');
    if (row.isSystem) throw new ConflictException(SYSTEM_LOCKED);
    return super.remove(tenant, id); // a type that still has series is refused by the FK (409)
  }

  /** Installs the default voucher types, each with one default series. Safe to repeat. */
  seedDefault(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        let typesCreated = 0;
        let seriesCreated = 0;
        const { types, series } = VOUCHER_TYPES_PRESET.data;
        for (const t of types) {
          let [type] = await tx
            .select()
            .from(acVoucherType)
            .where(sql`lower(${acVoucherType.code}) = lower(${t.code})`);
          if (!type) {
            [type] = await tx
              .insert(acVoucherType)
              .values({
                code: t.code,
                name: t.name,
                kind: t.kind,
                isSystem: true,
              })
              .returning();
            typesCreated += 1;
          }
          const [hasSeries] = await tx
            .select({ id: acSeries.id })
            .from(acSeries)
            .where(eq(acSeries.voucherTypeId, type.id))
            .limit(1);
          if (hasSeries) continue;
          await tx.insert(acSeries).values({
            voucherTypeId: type.id,
            code: t.code,
            name: `${t.name} (default)`,
            prefixTemplate: series.prefixTemplate.replace('{code}', t.code),
            padding: series.padding,
            resetPolicy: series.resetPolicy,
            fiscalYearStartMonth: series.fiscalYearStartMonth,
            isDefault: true,
          });
          seriesCreated += 1;
        }
        return { typesCreated, seriesCreated };
      }),
    );
  }
}
