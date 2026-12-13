import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, ne } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { SeriesResetPolicy } from '@boilerplate/contracts';
import { TenantCrudService } from '../../core/common/crud/tenant-crud.service';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { numberSeries } from '../../core/database/schema/tenant-schema';
import { formatNumber, NumberingService } from '../../core/numbering';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { CreateSeriesDto } from './dto/create-series.dto';
import type { UpdateSeriesDto } from './dto/update-series.dto';
import {
  NumberingRuleError,
  assertPrefixTemplate,
  periodKey,
  renderPrefix,
} from './domain/numbering-period';
import { acSeries } from './entities/series';
import { acVoucherType } from './entities/voucher-type';

/** The `number_series` key for a voucher series; the counter row is per series and period. */
export const seriesKey = (seriesId: string) => `ac-series-${seriesId}`;

const FORMAT_LOCKED =
  'Prefix, padding, reset policy and fiscal year start cannot change once numbers have been issued';

function rule<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof NumberingRuleError)
      throw new BadRequestException(e.message);
    throw e;
  }
}

@Injectable()
export class SeriesService extends TenantCrudService<typeof acSeries> {
  constructor(
    tenantDb: TenantDbService,
    private readonly numbering: NumberingService,
  ) {
    super(tenantDb, acSeries, 'Series', {
      fields: {
        code: acSeries.code,
        name: acSeries.name,
        voucherTypeId: acSeries.voucherTypeId,
        resetPolicy: acSeries.resetPolicy,
        isDefault: acSeries.isDefault,
        isActive: acSeries.isActive,
        createdAt: acSeries.createdAt,
      },
      searchFields: ['code', 'name'],
      defaultSort: { field: 'code', direction: 'asc' },
    });
  }

  private async hasIssued(tx: NodePgDatabase, id: string): Promise<boolean> {
    const [row] = await tx
      .select({ id: numberSeries.id })
      .from(numberSeries)
      .where(eq(numberSeries.seriesKey, seriesKey(id)))
      .limit(1);
    return !!row;
  }

  override createFromDto(tenant: TenantContext, dto: CreateSeriesDto) {
    const policy = dto.resetPolicy ?? 'fiscal-year';
    const template = dto.prefixTemplate ?? '';
    rule(() => assertPrefixTemplate(template, policy));
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [type] = await tx
          .select()
          .from(acVoucherType)
          .where(eq(acVoucherType.id, dto.voucherTypeId));
        if (!type) throw new NotFoundException('Voucher type not found');
        const [existing] = await tx
          .select({ id: acSeries.id })
          .from(acSeries)
          .where(eq(acSeries.voucherTypeId, type.id))
          .limit(1);
        const isDefault = dto.isDefault ?? !existing; // the first series of a type is its default
        if (isDefault)
          await tx
            .update(acSeries)
            .set({ isDefault: false })
            .where(eq(acSeries.voucherTypeId, type.id));
        const [row] = await tx
          .insert(acSeries)
          .values({
            voucherTypeId: type.id,
            code: dto.code,
            name: dto.name,
            prefixTemplate: template,
            padding: dto.padding ?? 5,
            resetPolicy: policy,
            fiscalYearStartMonth: dto.fiscalYearStartMonth ?? 4,
            isDefault,
            isActive: dto.isActive ?? true,
          })
          .returning();
        return row;
      }),
    );
  }

  override updateFromDto(
    tenant: TenantContext,
    id: string,
    dto: UpdateSeriesDto,
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [cur] = await tx
          .select()
          .from(acSeries)
          .where(eq(acSeries.id, id))
          .for('update');
        if (!cur) throw new NotFoundException('Series not found');
        const next = {
          voucherTypeId: dto.voucherTypeId ?? cur.voucherTypeId,
          prefixTemplate: dto.prefixTemplate ?? cur.prefixTemplate,
          padding: dto.padding ?? cur.padding,
          resetPolicy: (dto.resetPolicy ??
            cur.resetPolicy) as SeriesResetPolicy,
          fiscalYearStartMonth:
            dto.fiscalYearStartMonth ?? cur.fiscalYearStartMonth,
        };
        const formatChanged = (
          Object.keys(next) as Array<keyof typeof next>
        ).some((k) => next[k] !== cur[k]);
        if (formatChanged && (await this.hasIssued(tx, id)))
          throw new ConflictException(FORMAT_LOCKED);
        rule(() => assertPrefixTemplate(next.prefixTemplate, next.resetPolicy));
        if (next.voucherTypeId !== cur.voucherTypeId) {
          const [type] = await tx
            .select({ id: acVoucherType.id })
            .from(acVoucherType)
            .where(eq(acVoucherType.id, next.voucherTypeId));
          if (!type) throw new NotFoundException('Voucher type not found');
        }
        if (dto.isDefault === false && cur.isDefault)
          throw new BadRequestException(
            'Make another series the default instead of unsetting this one',
          );
        if (dto.isDefault === true && !cur.isDefault) {
          await tx
            .update(acSeries)
            .set({ isDefault: false })
            .where(
              and(
                eq(acSeries.voucherTypeId, next.voucherTypeId),
                ne(acSeries.id, id),
              ),
            );
        }
        const [row] = await tx
          .update(acSeries)
          .set({
            ...next,
            code: dto.code ?? cur.code,
            name: dto.name ?? cur.name,
            isDefault: dto.isDefault ?? cur.isDefault,
            isActive: dto.isActive ?? cur.isActive,
            updatedAt: new Date(),
          })
          .where(eq(acSeries.id, id))
          .returning();
        return row;
      }),
    );
  }

  override async remove(tenant: TenantContext, id: string) {
    assertFound(await this.getRow(tenant, id), 'Series');
    const issued = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.hasIssued(db, id),
    );
    if (issued)
      throw new ConflictException(
        'A series that has issued numbers cannot be deleted; deactivate it instead',
      );
    return super.remove(tenant, id);
  }

  /** The number the next voucher would get on `date`. Read-only: it never consumes a number. */
  async preview(tenant: TenantContext, id: string, date: string) {
    const row = await this.getRow(tenant, id);
    const period = rule(() =>
      periodKey(
        date,
        row.resetPolicy as SeriesResetPolicy,
        row.fiscalYearStartMonth,
      ),
    );
    const prefix = rule(() => renderPrefix(row.prefixTemplate, period));
    const [counter] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(numberSeries)
        .where(
          and(
            eq(numberSeries.seriesKey, seriesKey(id)),
            eq(numberSeries.periodKey, period),
          ),
        ),
    );
    const value = (counter?.lastNumber ?? 0n) + 1n;
    return {
      seriesId: id,
      periodKey: period,
      next: formatNumber(prefix, value, row.padding),
    };
  }

  /**
   * Issues the next gapless number. Call ONLY from the transaction that posts the voucher (T-172): the counter
   * row stays locked until it ends, so a rollback returns the number. There is deliberately no HTTP endpoint
   * for this, because a number issued without a voucher would leave a gap.
   */
  async issueNumber(tx: NodePgDatabase, id: string, voucherDate: string) {
    // FOR SHARE: a concurrent update of the format (FOR UPDATE) waits for this transaction, so the
    // counter row can never carry a prefix or padding that differs from the series row.
    const [row] = await tx
      .select()
      .from(acSeries)
      .where(eq(acSeries.id, id))
      .for('share');
    if (!row) throw new NotFoundException('Series not found');
    if (!row.isActive) throw new BadRequestException('Series is inactive');
    const period = rule(() =>
      periodKey(
        voucherDate,
        row.resetPolicy as SeriesResetPolicy,
        row.fiscalYearStartMonth,
      ),
    );
    const prefix = rule(() => renderPrefix(row.prefixTemplate, period));
    const issued = await this.numbering.next(tx, seriesKey(id), period, {
      prefix,
      padding: row.padding,
    });
    return {
      seriesId: id,
      periodKey: period,
      value: issued.value,
      formatted: issued.formatted,
    };
  }
}
