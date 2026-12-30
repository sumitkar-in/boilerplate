import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Queue } from 'bullmq';
import {
  GSP_PROVIDER,
  GspError,
  type GspProvider,
} from '../../core/adapters/gsp/gsp.port';
import { assertFound } from '../../core/common/crud/crud.helpers';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import {
  BranchAccessService,
  CompanyProfileService,
  inScope,
  LegalEntitiesService,
} from '../../core/org';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { TenantsService } from '../../core/tenants/tenants.service';
import {
  einvoiceJson,
  einvoiceProblems,
  ewayBillJson,
  type EinvoiceSource,
  type Transport,
} from './domain/einvoice';
import type { EinvoiceCancelDto, EinvoiceSubmitDto } from './dto/einvoice.dto';
import {
  cancellable,
  IRN_CANCEL_RULES,
  type IrnCancelData,
} from './rules/einvoice-cancel';
import { AuditLogService } from '../../core/common/audit-log.service';
import { acEinvoice } from './entities/einvoice';
import { fromJobTenant, toJobTenant, type JobTenant } from './jobs/job-tenant';
import { acParty } from './entities/party';
import { acPartyDetails } from './entities/party-details';
import { acTaxDocument, acTaxDocumentItem, acTaxLine } from './entities/tax';
import { acVoucher } from './entities/voucher';
import { ACCOUNTING_CSV_QUEUE } from './jobs/accounting-csv.types';
import { GST_RETURN_RULES, type GstReturnData } from './rules/returns/gstr';

export const GSP_SUBMIT_JOB = 'gsp-submit';
export type GspJobData = {
  tenant: JobTenant;
  voucherId: string;
  type: 'einvoice' | 'ewaybill';
};

type DocType = GspJobData['type'];

/** E-invoices and e-way bills. Posting never depends on the provider: this only reads what was posted. */
@Injectable()
export class EinvoiceService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly company: CompanyProfileService,
    private readonly companies: LegalEntitiesService,
    private readonly access: BranchAccessService,
    private readonly tenants: TenantsService,
    private readonly audit: AuditLogService,
    @Inject(GSP_PROVIDER) private readonly gsp: GspProvider,
    @InjectQueue(ACCOUNTING_CSV_QUEUE) private readonly queue: Queue,
    private readonly clock: TenantClock,
  ) {}

  /** Our sales and credit notes to registered or foreign buyers, newest first, with what was sent for each. */
  async list(tenant: TenantContext, q: ListQueryDto) {
    const scope = await this.access.scope(tenant);
    const limit = q.limit ?? 50;
    const offset = q.offset ?? 0;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const where = and(
        inArray(acTaxDocument.kind, ['sales', 'sales_return']),
        sql`(${acTaxDocument.buyerGstin} IS NOT NULL OR ${acTaxDocument.supplyCategory} LIKE 'export%')`,
        // A reversed document stays listed while its IRN still has to be cancelled.
        sql`(NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acTaxDocument.voucherId})
          OR EXISTS (SELECT 1 FROM ac_einvoices e WHERE e.voucher_id = ${acTaxDocument.voucherId}
            AND e.status = 'generated'))`,
        scope === null ? undefined : inArray(acVoucher.branchId, [...scope]),
      );
      const join = eq(acVoucher.id, acTaxDocument.voucherId);
      const rows = await db
        .select({
          voucherId: acTaxDocument.voucherId,
          documentNo: acTaxDocument.documentNo,
          date: acTaxDocument.documentDate,
          party: acParty.name,
        })
        .from(acTaxDocument)
        .innerJoin(acVoucher, join)
        .leftJoin(acParty, eq(acParty.id, acTaxDocument.partyId))
        .where(where)
        .orderBy(desc(acTaxDocument.documentDate), desc(acVoucher.number))
        .limit(limit)
        .offset(offset);
      const [{ total }] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(acTaxDocument)
        .innerJoin(acVoucher, join)
        .where(where);
      const sent = rows.length
        ? await db
            .select()
            .from(acEinvoice)
            .where(
              inArray(
                acEinvoice.voucherId,
                rows.map((r) => r.voucherId),
              ),
            )
        : [];
      const state = (id: string, type: DocType) =>
        sent.find((s) => s.voucherId === id && s.docType === type);
      return {
        total,
        limit,
        offset,
        providerEnabled: this.gsp.enabled,
        rows: rows.map((r) => ({
          ...r,
          einvoiceStatus: state(r.voucherId, 'einvoice')?.status ?? null,
          irn: state(r.voucherId, 'einvoice')?.reference ?? null,
          ewaybillStatus: state(r.voucherId, 'ewaybill')?.status ?? null,
          ewaybillNo: state(r.voucherId, 'ewaybill')?.reference ?? null,
          error:
            state(r.voucherId, 'einvoice')?.error ??
            state(r.voucherId, 'ewaybill')?.error ??
            null,
        })),
      };
    });
  }

  /** The file to send, or the reasons it cannot be made yet. */
  async json(
    tenant: TenantContext,
    voucherId: string,
    type: DocType,
    transport?: Transport,
  ) {
    const source = await this.source(tenant, voucherId);
    const problems = einvoiceProblems(source);
    if (problems.length > 0) throw new BadRequestException(problems.join('; '));
    return type === 'einvoice'
      ? einvoiceJson(source)
      : ewayBillJson(source, transport ?? { distanceKm: 0 });
  }

  /** Queues the submission; the worker sends it. */
  async submit(
    tenant: TenantContext,
    voucherId: string,
    dto: EinvoiceSubmitDto,
  ) {
    if (!this.gsp.enabled)
      throw new ConflictException(
        'No GST provider is set up: download the file and upload it',
      );
    const { type, ...transport } = dto;
    await this.json(tenant, voucherId, type, transport as Transport);
    if (type === 'ewaybill')
      await this.assertStandingForMovement(tenant, voucherId);
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .insert(acEinvoice)
        .values({ voucherId, docType: type, status: 'pending', transport })
        .onConflictDoUpdate({
          target: [acEinvoice.voucherId, acEinvoice.docType],
          set: {
            status: 'pending',
            transport,
            error: null,
            updatedAt: new Date(),
          },
          // A number already issued is never asked for twice, even after it is cancelled.
          setWhere: sql`${acEinvoice.status} NOT IN ('generated', 'cancelled')`,
        })
        .returning();
      if (!row)
        throw new ConflictException('This was already generated or cancelled');
    });
    await this.queue.add(
      GSP_SUBMIT_JOB,
      {
        tenant: toJobTenant(tenant),
        voucherId,
        type,
      } satisfies GspJobData,
      { removeOnComplete: true, removeOnFail: true },
    );
    return { status: 'pending' };
  }

  /** Cancels an issued IRN or e-way bill. The voucher is untouched: reverse it to undo the books. */
  async cancel(
    tenant: TenantContext,
    voucherId: string,
    dto: EinvoiceCancelDto,
  ) {
    const type: DocType = dto.type ?? 'einvoice';
    const name = type === 'einvoice' ? 'IRN' : 'e-way bill';
    const scope = await this.access.scope(tenant);
    const number = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [voucher] = await db
        .select({ branchId: acVoucher.branchId })
        .from(acVoucher)
        .where(eq(acVoucher.id, voucherId));
      assertFound(
        voucher && inScope(scope, voucher.branchId) ? voucher : undefined,
        'Document',
      );
      const sent = await db
        .select()
        .from(acEinvoice)
        .where(eq(acEinvoice.voucherId, voucherId));
      const found = sent.find((s) => s.docType === type);
      if (found?.status !== 'generated' || !found.reference)
        throw new ConflictException(`There is no issued ${name} to cancel`);
      if (
        type === 'einvoice' &&
        sent.some(
          (s) =>
            s.docType === 'ewaybill' &&
            (s.status === 'generated' || s.status === 'pending'),
        )
      )
        throw new ConflictException(
          'Cancel the e-way bill first: this IRN has one',
        );
      const rule = IRN_CANCEL_RULES.resolve<IrnCancelData>(
        'accounting.einvoice.cancel',
        await this.clock.today(tenant),
      ).data;
      const hours =
        type === 'einvoice' ? rule.windowHours : rule.ewayBillWindowHours;
      // The row is not written again after the number is issued, so this is when it was.
      if (!cancellable(found.updatedAt, hours))
        throw new ConflictException(
          `The ${name} can be cancelled only within ${hours} hours of issue`,
        );
      return found.reference;
    });
    const { reasonCode, remarks } = dto;
    try {
      if (type === 'einvoice')
        await this.gsp.cancelIrn({ irn: number, reasonCode, remarks });
      else await this.gsp.cancelEwayBill({ number, reasonCode, remarks });
    } catch (e) {
      if (e instanceof GspError) throw new ConflictException(e.message);
      throw e;
    }
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(acEinvoice)
        .set({
          status: 'cancelled',
          cancelReason: reasonCode,
          cancelRemarks: remarks,
          error: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(acEinvoice.voucherId, voucherId),
            eq(acEinvoice.docType, type),
          ),
        ),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: `accounting.${type}.cancelled`,
      metadata: { voucherId, reasonCode },
    });
    return { status: 'cancelled' };
  }

  /** Nothing moves under a reversed document or a cancelled IRN. */
  private async assertStandingForMovement(
    tenant: TenantContext,
    voucherId: string,
  ) {
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [reversed] = await db
        .select({ id: acVoucher.id })
        .from(acVoucher)
        .where(eq(acVoucher.reversalOfId, voucherId));
      if (reversed)
        throw new ConflictException('This document has been reversed');
      const [cancelled] = await db
        .select({ status: acEinvoice.status })
        .from(acEinvoice)
        .where(
          and(
            eq(acEinvoice.voucherId, voucherId),
            eq(acEinvoice.docType, 'einvoice'),
            eq(acEinvoice.status, 'cancelled'),
          ),
        );
      if (cancelled)
        throw new ConflictException('The IRN of this document was cancelled');
    });
  }

  /** Runs in the worker. */
  async send({ tenant: t, voucherId, type }: GspJobData) {
    const tenant = fromJobTenant(t);
    const key = and(
      eq(acEinvoice.voucherId, voucherId),
      eq(acEinvoice.docType, type),
    );
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(acEinvoice).where(key),
    );
    if (!row || row.status === 'generated' || row.status === 'cancelled')
      return;
    const set = (values: Partial<typeof acEinvoice.$inferInsert>) =>
      this.tenantDb.withTenantDb(tenant, (db) =>
        db
          .update(acEinvoice)
          .set({ ...values, updatedAt: new Date() })
          .where(key),
      );
    try {
      if (type === 'ewaybill')
        await this.assertStandingForMovement(tenant, voucherId);
      const body = await this.json(
        tenant,
        voucherId,
        type,
        row.transport as unknown as Transport,
      );
      const result =
        type === 'einvoice'
          ? await this.gsp.generateIrn(body)
          : await this.gsp.generateEwayBill(body);
      await set({ status: 'generated', error: null, ...result });
    } catch (e) {
      const known =
        e instanceof GspError ||
        e instanceof BadRequestException ||
        e instanceof ConflictException;
      await set({
        status: 'failed',
        error: (known ? e.message : 'The provider could not be reached').slice(
          0,
          500,
        ),
      });
    }
  }

  /** The facts of an outward document, as filed and as printed. */
  async source(
    tenant: TenantContext,
    voucherId: string,
  ): Promise<EinvoiceSource> {
    const scope = await this.access.scope(tenant);
    const company = await this.company.get(tenant);
    const settings = await this.tenants.getSettings(tenant.tenantId);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [found] = await db
        .select({ doc: acTaxDocument, branchId: acVoucher.branchId })
        .from(acTaxDocument)
        .innerJoin(acVoucher, eq(acVoucher.id, acTaxDocument.voucherId))
        .where(eq(acTaxDocument.voucherId, voucherId));
      assertFound(
        found && inScope(scope, found.branchId) ? found : undefined,
        'Document',
      );
      const { doc } = found;
      const entity = await this.companies.ofBranch(db, found.branchId);
      const [original] = doc.originalVoucherId
        ? await db
            .select()
            .from(acTaxDocument)
            .where(eq(acTaxDocument.voucherId, doc.originalVoucherId))
        : [];
      const [party] = doc.partyId
        ? await db
            .select({ name: acParty.name, details: acPartyDetails })
            .from(acParty)
            .leftJoin(acPartyDetails, eq(acPartyDetails.partyId, acParty.id))
            .where(eq(acParty.id, doc.partyId))
        : [];
      const items = await db
        .select()
        .from(acTaxDocumentItem)
        .where(eq(acTaxDocumentItem.voucherId, voucherId))
        .orderBy(asc(acTaxDocumentItem.itemNo));
      const lines = await db
        .select()
        .from(acTaxLine)
        .where(eq(acTaxLine.voucherId, voucherId));
      const heads = GST_RETURN_RULES.resolve<GstReturnData>(
        'accounting.gst.returns',
        doc.documentDate,
      ).data.heads;
      const tax = (itemNo: number, head: string) =>
        lines
          .filter(
            (l) =>
              l.itemNo === itemNo && heads[l.component.toLowerCase()] === head,
          )
          .reduce((sum, l) => sum + l.amountMinor, 0n);
      return {
        documentNo: doc.documentNo ?? '',
        date: doc.documentDate,
        kind: doc.kind,
        category: doc.supplyCategory,
        reverseCharge: doc.reverseCharge,
        placeOfSupply: doc.placeOfSupply,
        currency: doc.currency,
        original: original?.documentNo
          ? { documentNo: original.documentNo, date: original.documentDate }
          : undefined,
        seller: {
          gstin: doc.sellerGstin,
          name:
            entity?.name ??
            (settings?.companyName?.trim() || tenant.tenantSlug),
          address: entity ? entity.address : company.address,
          city: entity ? entity.city : company.city,
          pin: entity ? entity.pinCode : company.pinCode,
        },
        buyer: {
          gstin: doc.buyerGstin,
          name: party?.name ?? '',
          address: party?.details?.address ?? null,
          city: party?.details?.city ?? null,
          pin: party?.details?.postalCode ?? null,
        },
        items: items.map((i) => ({
          hsnCode: i.hsnCode,
          unitCode: i.unitCode,
          quantity: i.quantity,
          rateBp: i.rateBp,
          taxableMinor: i.taxableMinor,
          igst: tax(i.itemNo, 'igst'),
          cgst: tax(i.itemNo, 'cgst'),
          sgst: tax(i.itemNo, 'sgst'),
          cess: tax(i.itemNo, 'cess'),
        })),
      };
    });
  }
}
