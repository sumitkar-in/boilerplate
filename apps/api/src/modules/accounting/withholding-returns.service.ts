import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { AuditLogService } from '../../core/common/audit-log.service';
import { SecretCipher } from '../../core/common/crypto/secret-cipher';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { isGstin } from '../../core/common/gstin';
import { piiConfig } from '../../core/config/pii.config';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { scopeCondition } from './branch-scope';
import { isPan, maskPan, panOfGstin, payeeType } from './domain/pan';
import type {
  CertificateDto,
  ChallanDto,
  IssuedDto,
  QuarterDto,
} from './dto/withholding-returns.dto';
import { acLedger } from './entities/ledger';
import { acParty } from './entities/party';
import { acVoucher, acSettings } from './entities/voucher';
import { acVoucherDraft } from './entities/voucher-draft';
import { acVoucherType } from './entities/voucher-type';
import {
  acWithholdingEntry,
  acWithholdingSection,
} from './entities/withholding';
import {
  acPartyPan,
  acTaxChallan,
  acTaxChallanEntry,
  acWithholdingCertificate,
  acWithholdingIssued,
} from './entities/withholding-returns';
import { WITHHOLDING_YEAR_START_MONTH } from './rules/presets/withholding-in';
import { VoucherDraftsService } from './voucher-drafts.service';

const PURPOSE = 'Accounting PAN';

/** First and last day of a quarter of the financial year that starts in `year`. */
function quarterRange(year: number, quarter: number) {
  const start = WITHHOLDING_YEAR_START_MONTH - 1 + (quarter - 1) * 3;
  const iso = (m: number, d: number) =>
    new Date(Date.UTC(year, m, d)).toISOString().slice(0, 10);
  return {
    from: iso(start, 1),
    to: iso(start + 3, 0),
    yearStart: iso(WITHHOLDING_YEAR_START_MONTH - 1, 1),
  };
}

/** Entries whose document still stands. */
const standing = sql`NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acWithholdingEntry.voucherId})`;

/** PAN, lower-rate certificates, challans and quarterly return data. */
@Injectable()
export class WithholdingReturnsService {
  private readonly cipher: SecretCipher;

  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly drafts: VoucherDraftsService,
    private readonly access: BranchAccessService,
    private readonly audit: AuditLogService,
    @Inject(piiConfig.KEY)
    pii: ConfigType<typeof piiConfig>,
  ) {
    this.cipher = new SecretCipher(PURPOSE, pii.secretKeys, [
      process.env.JWT_SECRET,
      process.env.AI_SIGNING_KEY,
      pii.indexKey || undefined,
    ]);
  }

  async setPan(tenant: TenantContext, partyId: string, given: string) {
    const pan = given.trim().toUpperCase();
    if (!isPan(pan)) throw new BadRequestException('That is not a PAN');
    if (!this.cipher.configured)
      throw new ServiceUnavailableException(
        'Set HR_PII_KEYS before storing identifiers',
      );
    const values = {
      panSealed: this.cipher.seal(`${tenant.tenantId}:${partyId}:pan`, pan),
      panMasked: maskPan(pan),
      payeeType: payeeType(pan),
      updatedBy: tenant.userId,
      updatedAt: new Date(),
    };
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [party] = await db
        .select({ taxId: acParty.taxId })
        .from(acParty)
        .where(eq(acParty.id, partyId));
      const { taxId } = assertFound(party, 'Party');
      if (isGstin(taxId) && panOfGstin(taxId!.trim().toUpperCase()) !== pan)
        throw new BadRequestException(
          "The PAN does not match the party's GSTIN",
        );
      await db
        .insert(acPartyPan)
        .values({ partyId, ...values })
        .onConflictDoUpdate({ target: acPartyPan.partyId, set: values });
    });
    // The number itself is never logged.
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.party.pan_set',
      metadata: { partyId },
    });
    return this.pan(tenant, partyId);
  }

  async pan(tenant: TenantContext, partyId: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          masked: acPartyPan.panMasked,
          payeeType: acPartyPan.payeeType,
        })
        .from(acPartyPan)
        .where(eq(acPartyPan.partyId, partyId)),
    );
    return {
      partyId,
      masked: row?.masked ?? null,
      payeeType: row?.payeeType ?? null,
    };
  }

  listCertificates(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) =>
      (
        await db
          .select({ c: acWithholdingCertificate, party: acParty.name })
          .from(acWithholdingCertificate)
          .innerJoin(acParty, eq(acParty.id, acWithholdingCertificate.partyId))
          .orderBy(desc(acWithholdingCertificate.validFrom))
      ).map(({ c, party }) => ({
        ...c,
        party,
        limitMinor: c.limitMinor.toString(),
      })),
    );
  }

  async addCertificate(tenant: TenantContext, dto: CertificateDto) {
    if (dto.validTo < dto.validFrom)
      throw new BadRequestException('The certificate ends before it starts');
    const id = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [party] = await db
        .select({ id: acParty.id })
        .from(acParty)
        .where(eq(acParty.id, dto.partyId));
      assertFound(party, 'Party');
      const code = await this.currencyOf(db);
      const [row] = await db
        .insert(acWithholdingCertificate)
        .values({
          ...dto,
          limitMinor: BigInt(dto.limitMinor),
          currency: code,
          createdBy: tenant.userId,
        })
        .returning({ id: acWithholdingCertificate.id });
      return row.id;
    });
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.withholding.certificate_added',
      metadata: { certificateId: id, partyId: dto.partyId, rateBp: dto.rateBp },
    });
    return { id };
  }

  /** Pays deducted tax to the government; each deduction can be on one live challan only. */
  async addChallan(tenant: TenantContext, dto: ChallanDto) {
    const interest = BigInt(dto.interestMinor ?? '0');
    const lateFee = BigInt(dto.lateFeeMinor ?? '0');
    if (interest + lateFee > 0n && !dto.chargesLedgerId)
      throw new BadRequestException('Choose a ledger for interest and fees');
    const scope = await this.access.scope(tenant);
    const done = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':ac-challan'))`,
        );
        const entries = await tx
          .select({ e: acWithholdingEntry })
          .from(acWithholdingEntry)
          .innerJoin(acVoucher, eq(acVoucher.id, acWithholdingEntry.voucherId))
          .where(
            and(
              inArray(acWithholdingEntry.voucherId, dto.voucherIds),
              eq(acWithholdingEntry.kind, dto.kind),
              standing,
              scopeCondition(acVoucher.branchId, scope),
            ),
          );
        if (entries.length !== dto.voucherIds.length)
          throw new BadRequestException(
            `Every deduction must be a standing ${dto.kind.toUpperCase()} entry`,
          );
        const paid = await this.challanOf(tx, dto.voucherIds);
        if (paid.size)
          throw new ConflictException('A deduction is already on a challan');
        const lines: Array<{
          ledgerId: string;
          side: 'debit' | 'credit';
          minor: string;
        }> = [];
        const byLedger = new Map<string, bigint>();
        for (const { e } of entries) {
          const [section] = await tx
            .select({ ledgerId: acWithholdingSection.ledgerId })
            .from(acWithholdingSection)
            .where(
              and(
                eq(acWithholdingSection.code, e.sectionCode),
                lte(acWithholdingSection.effectiveFrom, e.entryDate),
              ),
            )
            .orderBy(desc(acWithholdingSection.effectiveFrom))
            .limit(1);
          const ledger = assertFound(section, 'Section').ledgerId;
          byLedger.set(ledger, (byLedger.get(ledger) ?? 0n) + e.amountMinor);
        }
        let tax = 0n;
        for (const [ledgerId, amount] of byLedger) {
          tax += amount;
          if (amount > 0n)
            lines.push({ ledgerId, side: 'debit', minor: amount.toString() });
        }
        if (interest + lateFee > 0n) {
          await this.assertNature(tx, dto.chargesLedgerId!, 'expense');
          lines.push({
            ledgerId: dto.chargesLedgerId!,
            side: 'debit',
            minor: (interest + lateFee).toString(),
          });
        }
        await this.assertNature(tx, dto.paidFromLedgerId, 'asset');
        const total = tax + interest + lateFee;
        if (total === 0n)
          throw new BadRequestException('There is nothing to pay');
        lines.push({
          ledgerId: dto.paidFromLedgerId,
          side: 'credit',
          minor: total.toString(),
        });
        const [type] = await tx
          .select({ id: acVoucherType.id })
          .from(acVoucherType)
          .where(
            and(
              eq(acVoucherType.kind, 'journal'),
              eq(acVoucherType.isActive, true),
            ),
          )
          .orderBy(acVoucherType.code)
          .limit(1);
        if (!type)
          throw new ConflictException('Set up a journal voucher type first');
        const code = await this.currencyOf(tx);
        const moved = await this.drafts.moveWithin(tenant, tx, 'journal', {
          voucherTypeId: type.id,
          voucherDate: dto.paidOn,
          currency: code,
          narration: `${dto.kind.toUpperCase()} challan ${dto.challanNo}`,
          lines,
        });
        const [row] = await tx
          .insert(acTaxChallan)
          .values({
            kind: dto.kind,
            challanNo: dto.challanNo,
            bankCode: dto.bankCode,
            paidOn: dto.paidOn,
            taxMinor: tax,
            interestMinor: interest,
            lateFeeMinor: lateFee,
            currency: code,
            draftId: moved.id,
            createdBy: tenant.userId,
          })
          .returning({ id: acTaxChallan.id });
        await tx.insert(acTaxChallanEntry).values(
          dto.voucherIds.map((voucherId) => ({
            challanId: row.id,
            voucherId,
          })),
        );
        return {
          id: row.id,
          draftId: moved.id,
          posted: Boolean(moved.posted),
          taxMinor: tax.toString(),
        };
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.withholding.challan',
      metadata: { challanId: done.id, entries: dto.voucherIds.length },
    });
    return done;
  }

  /** One row a deduction of the quarter, with the challan that paid it. PANs are masked. */
  async quarter(tenant: TenantContext, q: QuarterDto) {
    const scope = await this.access.scope(tenant);
    const range = quarterRange(q.year, q.quarter);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const found = await db
        .select({
          e: acWithholdingEntry,
          number: acVoucher.number,
          party: acParty.name,
          pan: acPartyPan.panMasked,
        })
        .from(acWithholdingEntry)
        .innerJoin(acVoucher, eq(acVoucher.id, acWithholdingEntry.voucherId))
        .innerJoin(acParty, eq(acParty.id, acWithholdingEntry.partyId))
        .leftJoin(
          acPartyPan,
          eq(acPartyPan.partyId, acWithholdingEntry.partyId),
        )
        .where(
          and(
            eq(acWithholdingEntry.kind, q.kind),
            gte(acWithholdingEntry.entryDate, range.from),
            lte(acWithholdingEntry.entryDate, range.to),
            standing,
            scopeCondition(acVoucher.branchId, scope),
          ),
        )
        .orderBy(asc(acParty.name), asc(acWithholdingEntry.entryDate));
      const challans = await this.challanOf(
        db,
        found.map((f) => f.e.voucherId),
      );
      const issued = await db
        .select()
        .from(acWithholdingIssued)
        .where(
          and(
            eq(acWithholdingIssued.kind, q.kind),
            eq(acWithholdingIssued.yearStart, range.yearStart),
            eq(acWithholdingIssued.quarter, q.quarter),
          ),
        );
      return {
        ...range,
        rows: found.map(({ e, number, party, pan }) => {
          const c = challans.get(e.voucherId);
          return {
            voucherId: e.voucherId,
            number,
            date: e.entryDate,
            partyId: e.partyId,
            party,
            pan,
            sectionCode: e.sectionCode,
            currency: e.currency,
            baseMinor: e.baseMinor.toString(),
            amountMinor: e.amountMinor.toString(),
            challanNo: c?.challanNo ?? null,
            paidOn: c?.paidOn ?? null,
            bankCode: c?.bankCode ?? null,
          };
        }),
        issued: issued.map((i) => ({
          partyId: i.partyId,
          issuedOn: i.issuedOn,
          reference: i.reference,
        })),
      };
    });
  }

  async markIssued(tenant: TenantContext, dto: IssuedDto) {
    const { yearStart } = quarterRange(dto.year, dto.quarter);
    const values = {
      issuedOn: dto.issuedOn,
      reference: dto.reference ?? null,
      recordedBy: tenant.userId,
    };
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [party] = await db
        .select({ id: acParty.id })
        .from(acParty)
        .where(eq(acParty.id, dto.partyId));
      assertFound(party, 'Party');
      await db
        .insert(acWithholdingIssued)
        .values({
          partyId: dto.partyId,
          kind: dto.kind,
          yearStart,
          quarter: dto.quarter,
          ...values,
        })
        .onConflictDoUpdate({
          target: [
            acWithholdingIssued.partyId,
            acWithholdingIssued.kind,
            acWithholdingIssued.yearStart,
            acWithholdingIssued.quarter,
          ],
          set: values,
        });
    });
    return { partyId: dto.partyId };
  }

  /** The live challan of each deduction: not one whose journal was cancelled or reversed. */
  private async challanOf(db: NodePgDatabase, voucherIds: string[]) {
    if (!voucherIds.length)
      return new Map<string, typeof acTaxChallan.$inferSelect>();
    const rows = await db
      .select({ voucherId: acTaxChallanEntry.voucherId, c: acTaxChallan })
      .from(acTaxChallanEntry)
      .innerJoin(acTaxChallan, eq(acTaxChallan.id, acTaxChallanEntry.challanId))
      .innerJoin(acVoucherDraft, eq(acVoucherDraft.id, acTaxChallan.draftId))
      .where(
        and(
          inArray(acTaxChallanEntry.voucherId, voucherIds),
          sql`${acVoucherDraft.status} <> 'cancelled'`,
          sql`NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acVoucherDraft.voucherId})`,
        ),
      );
    return new Map(rows.map((r) => [r.voucherId, r.c]));
  }

  private async currencyOf(db: NodePgDatabase) {
    const [s] = await db
      .select({ currency: acSettings.baseCurrency })
      .from(acSettings);
    if (!s?.currency)
      throw new ConflictException('Set the base currency first');
    return s.currency;
  }

  private async assertNature(
    tx: NodePgDatabase,
    id: string,
    nature: 'asset' | 'expense',
  ) {
    const [ledger] = await tx
      .select({ nature: acLedger.nature })
      .from(acLedger)
      .where(eq(acLedger.id, id));
    if (ledger?.nature !== nature)
      throw new BadRequestException(`Choose an ${nature} ledger`);
  }
}
