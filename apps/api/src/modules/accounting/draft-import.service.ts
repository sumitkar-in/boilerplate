import { Injectable } from '@nestjs/common';
import { decimalToMinor } from '@boilerplate/contracts';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { and, ne, sql } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  groupDraftRows,
  type DraftGroup,
  type DraftRow,
} from './domain/draft-rows';
import { VoucherDraftDto } from './dto/voucher-draft.dto';
import { acLedger } from './entities/ledger';
import { acSettings, acVoucher } from './entities/voucher';
import { acVoucherDraft } from './entities/voucher-draft';
import { acVoucherType } from './entities/voucher-type';
import { VoucherDraftsService } from './voucher-drafts.service';

/**
 * Turns spreadsheet rows into drafts, never into posted vouchers. A reference already on a draft or voucher is
 * left alone, so running the same file twice creates nothing new.
 */
@Injectable()
export class DraftImportService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly drafts: VoucherDraftsService,
  ) {}

  async import(tenant: TenantContext, rows: DraftRow[]) {
    const { groups, errors } = groupDraftRows(rows);
    const lookups = await this.lookups(tenant);
    let created = 0;
    let existing = 0;
    for (const group of groups) {
      try {
        if (await this.taken(tenant, group.reference)) {
          existing += 1;
          continue;
        }
        await this.drafts.create(tenant, await this.toDto(group, lookups));
        created += 1;
      } catch (e) {
        errors.push({
          line: group.rows[0].line,
          message: e instanceof Error ? e.message.slice(0, 200) : 'Failed',
        });
      }
    }
    return { created, existing, errors };
  }

  private taken(tenant: TenantContext, reference: string) {
    const wanted = reference.toLowerCase();
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [draft] = await db
        .select({ id: acVoucherDraft.id })
        .from(acVoucherDraft)
        .where(
          and(
            sql`lower(${acVoucherDraft.payload} ->> 'reference') = ${wanted}`,
            ne(acVoucherDraft.status, 'cancelled'),
          ),
        )
        .limit(1);
      if (draft) return true;
      const [voucher] = await db
        .select({ id: acVoucher.id })
        .from(acVoucher)
        .where(sql`lower(${acVoucher.reference}) = ${wanted}`)
        .limit(1);
      return Boolean(voucher);
    });
  }

  private lookups(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [settings] = await db
        .select({ currency: acSettings.baseCurrency })
        .from(acSettings);
      const ledgers = await db
        .select({ id: acLedger.id, code: acLedger.code })
        .from(acLedger);
      const types = await db
        .select({ id: acVoucherType.id, code: acVoucherType.code })
        .from(acVoucherType);
      const byCode = (list: Array<{ id: string; code: string }>) =>
        new Map(list.map((x) => [x.code.toLowerCase(), x.id]));
      return {
        currency: settings?.currency,
        ledgers: byCode(ledgers),
        types: byCode(types),
      };
    });
  }

  private async toDto(
    group: DraftGroup,
    l: Awaited<ReturnType<DraftImportService['lookups']>>,
  ): Promise<VoucherDraftDto> {
    const { currency } = l;
    if (!currency) throw new Error('Set the accounting base currency first');
    const head = group.rows[0].raw;
    const lines = group.rows.map(({ line, raw }) => {
      const ledgerId = l.ledgers.get(raw.ledger?.toLowerCase() ?? '');
      if (!ledgerId) throw new Error(`Line ${line}: unknown ledger code`);
      if (Boolean(raw.debit) === Boolean(raw.credit))
        throw new Error(`Line ${line}: give a debit or a credit`);
      const minor = decimalToMinor(raw.debit || raw.credit, currency);
      if (!minor) throw new Error(`Line ${line}: the amount is not a number`);
      return {
        ledgerId,
        side: raw.debit ? 'debit' : 'credit',
        minor,
        narration: raw.lineNarration,
      };
    });
    const voucherTypeId = l.types.get(head.type?.toLowerCase() ?? '');
    if (!voucherTypeId) throw new Error('Unknown voucher type code');
    const dto = plainToInstance(VoucherDraftDto, {
      voucherTypeId,
      voucherDate: head.date,
      currency,
      reference: group.reference,
      narration: group.rows.find((r) => r.raw.narration)?.raw.narration,
      lines,
    });
    const problems = await validate(dto, { whitelist: true });
    if (problems.length)
      throw new Error('The date, amounts or text of this voucher are invalid');
    return dto;
  }
}
