import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { isGstin } from '../../core/common/gstin';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchesService, CompanyProfileService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { supplyCategory, type SupplyType } from './domain/supply';
import type { TaxLineDraft } from './domain/voucher';
import { acParty } from './entities/party';
import {
  acPartyTaxProfile,
  acTaxDocument,
  acTaxSettings,
} from './entities/tax';

export type TaxDocumentKind =
  'sales' | 'sales_return' | 'purchase' | 'purchase_return' | 'expense';

export interface TaxDocumentItemDraft {
  taxCodeId?: string;
  hsnCode?: string | null;
  unitCode?: string | null;
  quantity?: string | null;
  /** The value of the item without tax. */
  taxableMinor: bigint;
}

export interface TaxDocumentDraft {
  kind: TaxDocumentKind;
  /** The number on the document; the voucher's own number when not given. */
  documentNo?: string;
  /** The date on the document; the voucher's own date when not given. */
  documentDate?: string;
  partyId?: string;
  sellerGstin: string | null;
  buyerGstin: string | null;
  placeOfSupply: string | null;
  supplyCategory: string;
  reverseCharge: boolean;
  originalVoucherId?: string;
  reason?: string;
  items: Array<
    TaxDocumentItemDraft & {
      itemNo: number;
      /** The item of the corrected document that this one takes back. */
      originalItemNo?: number;
      rateBp: number;
      taxMinor: bigint;
    }
  >;
}

/**
 * The facts about a document that a return needs, gathered before posting. They are written by the posting
 * service with the voucher, so a voucher never lacks them and they are never worked out again later.
 */
@Injectable()
export class TaxDocumentsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly branches: BranchesService,
    private readonly company: CompanyProfileService,
  ) {}

  /** The recorded facts of a posted voucher and of the one it corrects. */
  async of(tenant: TenantContext, voucherId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const read = (id: string) =>
        db
          .select()
          .from(acTaxDocument)
          .where(eq(acTaxDocument.voucherId, id))
          .then((rows) => rows[0]);
      const document = await read(voucherId);
      const original = document?.originalVoucherId
        ? await read(document.originalVoucherId)
        : undefined;
      return { document, original };
    });
  }

  async describe(
    tenant: TenantContext,
    a: {
      kind: TaxDocumentKind;
      documentNo?: string;
      date: string;
      partyId?: string;
      branchId?: string;
      counterpartyJurisdiction?: string;
      originalVoucherId?: string;
      reverseCharge?: boolean;
      items: ReadonlyArray<TaxDocumentItemDraft>;
      taxLines?: readonly TaxLineDraft[];
    },
  ): Promise<TaxDocumentDraft> {
    const profile = await this.company.get(tenant);
    const sale = a.kind === 'sales' || a.kind === 'sales_return';
    const facts = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [settings] = await db.select().from(acTaxSettings);
      const [party] = a.partyId
        ? await db.select().from(acParty).where(eq(acParty.id, a.partyId))
        : [];
      const [own] = a.partyId
        ? await db
            .select()
            .from(acPartyTaxProfile)
            .where(eq(acPartyTaxProfile.partyId, a.partyId))
        : [];
      const branch = a.branchId
        ? await this.branches.registrationOf(db, a.branchId)
        : undefined;
      const home =
        branch?.jurisdictionCode ??
        (branch?.entityId ? undefined : settings?.jurisdictionCode);
      const [original] = a.originalVoucherId
        ? await db
            .select({ placeOfSupply: acTaxDocument.placeOfSupply })
            .from(acTaxDocument)
            .where(eq(acTaxDocument.voucherId, a.originalVoucherId))
        : [];
      return {
        // Another company never files under the main company's number.
        sellerGstin:
          branch?.taxRegistrationRef ??
          (branch?.entityId ? null : (profile.gstNumber ?? null)),
        buyerGstin: isGstin(party?.taxId)
          ? party.taxId!.trim().toUpperCase()
          : null,
        // A note that corrects a document is supplied where that document was.
        placeOfSupply:
          a.counterpartyJurisdiction ??
          original?.placeOfSupply ??
          own?.jurisdictionCode ??
          (isGstin(party?.taxId) ? party.taxId!.trim().slice(0, 2) : null) ??
          (own?.supplyType === 'overseas' ? null : home) ??
          null,
        supplyCategory: supplyCategory(
          (own?.supplyType as SupplyType | undefined) ?? 'regular',
          sale,
          a.date,
          {
            number: branch?.entityId ? null : (settings?.lutNumber ?? null),
            validFrom: settings?.lutValidFrom ?? null,
            validTo: settings?.lutValidTo ?? null,
          },
        ),
      };
    });
    return {
      kind: a.kind,
      documentNo: a.documentNo,
      partyId: a.partyId,
      originalVoucherId: a.originalVoucherId,
      reverseCharge: a.reverseCharge ?? false,
      ...facts,
      items: a.items.map((item, i) => ({
        ...item,
        itemNo: i + 1,
        rateBp: (a.taxLines ?? [])
          .filter((t) => t.itemNo === i + 1)
          .reduce((sum, t) => sum + t.rateBp, 0),
        taxMinor: (a.taxLines ?? [])
          .filter((t) => t.itemNo === i + 1)
          .reduce((sum, t) => sum + t.amountMinor, 0n),
      })),
    };
  }
}
