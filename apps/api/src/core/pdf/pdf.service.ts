import {
  BadRequestException,
  Inject,
  Injectable,
  PayloadTooLargeException,
} from '@nestjs/common';
import { currency, exponentOf } from '../money';
import { CompanyProfileService } from '../org/company-profile.service';
import { LegalEntitiesService } from '../org/legal-entities.service';
import { pdfConfig, type PdfConfig } from '../config/pdf.config';
import type { TenantContext } from '../tenants/tenant-context';
import { TenantsService } from '../tenants/tenants.service';
import { brandLines, logoFromDataUrl, safeColor } from './pdf-brand';
import { PdfDocumentError } from './pdf-layout';
import { renderPdf } from './pdf-renderer';
import type { PdfBrand, PdfDocument } from './pdf.types';

/** The colour used when a tenant has set none or an invalid one. */
const DEFAULT_BRAND_COLOR = '#35abc0';

/**
 * The one way a module produces a PDF (ADR 0102). It takes a `PdfDocument` (data only), puts the tenant's
 * company block and logo on every page, and returns the file. Modules never import a PDF library.
 */
@Injectable()
export class PdfService {
  constructor(
    @Inject(pdfConfig.KEY) private readonly cfg: PdfConfig,
    private readonly tenants: TenantsService,
    private readonly company: CompanyProfileService,
    private readonly companies: LegalEntitiesService,
  ) {}

  /** The tenant's name, colour, logo and company details, as printed at the top of every page. */
  async brandOf(
    tenant: TenantContext,
    issuer: {
      branchId?: string | null;
      entityId?: string | null;
      issuerName?: string;
    } = {},
  ): Promise<PdfBrand> {
    const [settings, profile, entity] = await Promise.all([
      this.tenants.getSettings(tenant.tenantId),
      this.company.get(tenant),
      issuer.entityId === undefined
        ? this.companies.forBranch(tenant, issuer.branchId)
        : issuer.entityId === null
          ? null
          : this.companies
              .all(tenant)
              .then((all) => all.find((e) => e.id === issuer.entityId) ?? null),
    ]);
    if (entity)
      return {
        name: issuer.issuerName ?? entity.name,
        color: safeColor(settings?.brandColor, DEFAULT_BRAND_COLOR),
        // The logo is the main company's: another company is named in words.
        logo: undefined,
        lines: brandLines({
          address: entity.address,
          city: entity.city,
          pinCode: entity.pinCode,
          phone: entity.phone,
          email: entity.email,
          gstNumber: entity.gstin,
          panNumber: entity.panNumber,
          cin: null,
        }),
      };
    return {
      name: settings?.companyName?.trim() || tenant.tenantSlug,
      color: safeColor(settings?.brandColor, DEFAULT_BRAND_COLOR),
      logo: logoFromDataUrl(settings?.logoUrl, this.cfg.maxLogoBytes),
      lines: brandLines({
        address: profile.address,
        city: profile.city,
        pinCode: profile.pinCode,
        phone: profile.phone,
        email: profile.email,
        gstNumber: profile.gstRegistered ? profile.gstNumber : null,
        panNumber: profile.panNumber,
        cin: profile.cinApplicable ? profile.cinNumber : null,
      }),
    };
  }

  /** The most rows one document may hold; list reports fetch up to this many. */
  get maxRows(): number {
    return this.cfg.maxRows;
  }

  /** The language of the request (`Accept-Language`) when it is a valid tag, else the configured default. */
  localeFor(acceptLanguage: string | undefined): string {
    const first = acceptLanguage?.split(',')[0]?.split(';')[0]?.trim();
    if (first && first !== '*') {
      try {
        return Intl.getCanonicalLocales(first)[0];
      } catch {
        // fall through to the default
      }
    }
    return this.cfg.defaultLocale;
  }

  async render(tenant: TenantContext, doc: PdfDocument): Promise<Buffer> {
    return this.draw(doc, await this.brandOf(tenant, doc));
  }

  /** For callers that already hold the brand (a batch of documents for one tenant). */
  async draw(doc: PdfDocument, brand: PdfBrand): Promise<Buffer> {
    try {
      return await renderPdf(doc, brand, {
        limits: this.cfg,
        exponentOf: (code) => exponentOf(currency(code)),
        now: new Date(),
      });
    } catch (e) {
      if (e instanceof PdfDocumentError)
        throw e.tooLarge
          ? new PayloadTooLargeException(e.message)
          : new BadRequestException(e.message);
      throw e;
    }
  }
}
