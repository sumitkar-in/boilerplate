import { BadRequestException, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, inArray, lte } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { currency, exponentOf } from '../../core/money';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { scopeCondition } from './branch-scope';
import { tallyXml } from './domain/tally';
import { acGroup } from './entities/group';
import { acLedger } from './entities/ledger';
import { acVoucher, acVoucherLine } from './entities/voucher';
import { acVoucherType } from './entities/voucher-type';
import { ACCOUNTING_CSV_LIMITS } from './jobs/accounting-csv.types';
import { AccountingSettingsService } from './settings.service';

const CHUNK = 1000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The books of a date range as one file TallyPrime can import (13.5). Run in the worker. */
@Injectable()
export class TallyExportService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly settings: AccountingSettingsService,
  ) {}

  async build(tenant: TenantContext, query: { from?: unknown; to?: unknown }) {
    const { from, to } = query;
    if (typeof from !== 'string' || !DAY.test(from))
      throw new BadRequestException('Give the first date');
    if (typeof to !== 'string' || !DAY.test(to) || to < from)
      throw new BadRequestException('Give a last date on or after the first');
    const { baseCurrency } = await this.settings.get(tenant);
    if (!baseCurrency)
      throw new BadRequestException('Set the base currency first');
    const scope = await this.access.scope(tenant);
    const max = ACCOUNTING_CSV_LIMITS.maxTallyVouchers;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const heads = await db
        .select({
          id: acVoucher.id,
          number: acVoucher.number,
          date: acVoucher.voucherDate,
          narration: acVoucher.narration,
          kind: acVoucherType.kind,
        })
        .from(acVoucher)
        .innerJoin(acVoucherType, eq(acVoucherType.id, acVoucher.voucherTypeId))
        .where(
          and(
            gte(acVoucher.voucherDate, from),
            lte(acVoucher.voucherDate, to),
            scopeCondition(acVoucher.branchId, scope),
          ),
        )
        .orderBy(asc(acVoucher.voucherDate), asc(acVoucher.number))
        .limit(max + 1);
      if (heads.length > max)
        throw new BadRequestException(
          `More than ${max} vouchers: choose a shorter range`,
        );
      const lines = new Map<string, Array<typeof acVoucherLine.$inferSelect>>();
      for (let i = 0; i < heads.length; i += CHUNK) {
        const found = await db
          .select()
          .from(acVoucherLine)
          .where(
            inArray(
              acVoucherLine.voucherId,
              heads.slice(i, i + CHUNK).map((h) => h.id),
            ),
          )
          .orderBy(asc(acVoucherLine.lineNo));
        for (const line of found)
          lines.set(line.voucherId, [
            ...(lines.get(line.voucherId) ?? []),
            line,
          ]);
      }
      const used = new Set([...lines.values()].flat().map((l) => l.ledgerId));
      const ledgers = (await db.select().from(acLedger)).filter((l) =>
        used.has(l.id),
      );
      const groups = await db.select().from(acGroup);
      const xml = tallyXml(
        groups,
        ledgers,
        heads.map((h) => ({ ...h, lines: lines.get(h.id) ?? [] })),
        exponentOf(currency(baseCurrency)),
      );
      return { xml, vouchers: heads.length };
    });
  }
}
