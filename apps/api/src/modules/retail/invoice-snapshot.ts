import { BadRequestException, Injectable } from '@nestjs/common';
import { CompanyProfileService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { PartiesService, PartyExtrasService } from '../accounting';

/** Who sold and who bought, as printed on the invoice. Kept on the bill: a later edit of a master changes nothing. */
export interface InvoiceSnapshot {
  seller: {
    gstin: string | null;
    stateCode: string | null;
    address: string;
  };
  buyer: {
    name: string;
    gstin: string | null;
    address: string;
    phone: string | null;
    email: string | null;
    shipTo?: string;
  } | null;
  /** The GST state code of the place of supply: the buyer's when registered, else the seller's. */
  placeOfSupply: string | null;
  /** How the supply is reported: ordinary, or to a SEZ or abroad. */
  supplyCategory?: string;
}

const join = (...parts: Array<string | null | undefined>) =>
  parts.filter(Boolean).join(', ');

@Injectable()
export class InvoiceSnapshotService {
  constructor(
    private readonly company: CompanyProfileService,
    private readonly parties: PartiesService,
    private readonly extras: PartyExtrasService,
  ) {}

  async take(
    tenant: TenantContext,
    partyId: string | undefined,
    shipToId?: string,
  ): Promise<InvoiceSnapshot> {
    const ship =
      shipToId && partyId
        ? await this.extras.address(tenant, partyId, shipToId)
        : null;
    if (shipToId && !ship)
      throw new BadRequestException("Choose one of the customer's addresses");
    const c = await this.company.get(tenant);
    const party = partyId ? await this.parties.contact(tenant, partyId) : null;
    const seller = {
      gstin: c.gstRegistered ? (c.gstNumber ?? null) : null,
      stateCode: c.gstStateCode ?? null,
      address: join(c.address, c.city, c.pinCode),
    };
    const gstin = party?.taxId ?? null;
    return {
      seller,
      buyer: party
        ? {
            name: party.name,
            gstin,
            address: join(party.address, party.city, party.postalCode),
            phone: party.phone,
            email: party.email,
            ...(ship && {
              shipTo: join(
                ship.label,
                ship.address,
                ship.city,
                ship.postalCode,
              ),
            }),
          }
        : null,
      placeOfSupply: gstin?.match(/^\d{2}/)?.[0] ?? seller.stateCode,
    };
  }
}

/** The snapshot with the registration and place of supply that the return will report. */
export function printedParties(
  snapshot: InvoiceSnapshot,
  doc: {
    sellerGstin: string | null;
    placeOfSupply: string | null;
    supplyCategory: string;
  },
): InvoiceSnapshot {
  return {
    ...snapshot,
    seller: {
      ...snapshot.seller,
      gstin: doc.sellerGstin ?? snapshot.seller.gstin,
    },
    placeOfSupply: doc.placeOfSupply ?? snapshot.placeOfSupply,
    supplyCategory: doc.supplyCategory,
  };
}
