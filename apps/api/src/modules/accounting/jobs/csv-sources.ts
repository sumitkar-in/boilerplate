import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import type { CostCentresService } from '../cost-centres.service';
import { CreateCostCentreDto } from '../dto/create-cost-centre.dto';
import { CreateLedgerDto } from '../dto/create-ledger.dto';
import type { LedgersService } from '../ledgers.service';
import { GstReportDto, type GstReport } from '../dto/gst-report.dto';
import type { GstReturnsService } from '../gst-returns.service';
import { CreatePartyDto } from '../dto/create-party.dto';
import { CreateHsnCodeDto, CreateUqcDto } from '../dto/tax-master.dto';
import type { HsnCodesService, UqcService } from '../tax-masters.service';
import type { PartiesService } from '../parties.service';
import type { AccountingCsvResource } from './accounting-csv.types';

type Row = Record<string, unknown>;

/** What the CSV job needs from one resource. Import goes through the same create path as the API. */
export interface CsvSource {
  page(
    tenant: TenantContext,
    query: object,
    limit: number,
    offset: number,
  ): Promise<{ rows: Row[]; matched: number }>;
  /** Saves one row; `existing` means the code is taken and the row was left alone. Throws with the reason. */
  save(
    tenant: TenantContext,
    raw: Record<string, string>,
  ): Promise<'created' | 'existing'>;
}

const gst = (service: GstReturnsService, report: GstReport): CsvSource => ({
  async page(tenant, query, limit, offset) {
    // The query was stored from a request body, so it is validated here like one.
    const q = await valid(GstReportDto, { ...query, report });
    const { rows } = await service.report(tenant, q);
    return { rows: rows.slice(offset, offset + limit), matched: rows.length };
  },
  save: () => Promise.reject(new Error('A GST report cannot be imported')),
});

async function valid<T extends object>(
  type: new () => T,
  raw: object,
): Promise<T> {
  const dto = plainToInstance(type, raw);
  const problems = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: false,
  });
  if (problems.length > 0) {
    throw new Error(
      problems.flatMap((p) => Object.values(p.constraints ?? {})).join('; '),
    );
  }
  return dto;
}

const parties = (service: PartiesService): CsvSource => ({
  async page(tenant, query, limit, offset) {
    const page = await service.list(tenant, { ...query, limit, offset });
    return { rows: page.rows as Row[], matched: page.total };
  },
  async save(tenant, raw) {
    const dto = await valid(CreatePartyDto, raw);
    if (await service.findByCode(tenant, dto.code)) return 'existing';
    await service.createFromDto(tenant, dto);
    return 'created';
  },
});

const costCentres = (service: CostCentresService): CsvSource => ({
  async page(tenant, query, limit, offset) {
    const page = await service.findAll(tenant, { ...query, limit, offset });
    const codes = await service.codes(tenant);
    const byId = new Map(codes.map((c) => [c.id, c.code]));
    return {
      rows: (page.rows as Row[]).map((r) => ({
        ...r,
        parentCode: byId.get(r.parentId as string),
      })),
      matched: page.total,
    };
  },
  async save(tenant, raw) {
    const { parentCode, isActive, ...rest } = raw;
    const codes = await service.codes(tenant);
    const find = (code: string) =>
      codes.find((c) => c.code.toLowerCase() === code.toLowerCase());
    if (rest.code && find(rest.code)) return 'existing';
    const parent = parentCode ? find(parentCode) : undefined;
    if (parentCode && !parent) {
      throw new Error(`Parent ${parentCode} does not exist`);
    }
    const dto = await valid(CreateCostCentreDto, {
      ...rest,
      parentId: parent?.id,
      ...(isActive ? { isActive: isActive.toLowerCase() !== 'false' } : {}),
    });
    await service.createFromDto(tenant, dto);
    return 'created';
  },
});

const ledgers = (service: LedgersService): CsvSource => ({
  async page(tenant, query, limit, offset) {
    const page = await service.findAll(tenant, { ...query, limit, offset });
    const names = new Map(
      (await service.groupRefs(tenant)).map((g) => [g.id, g.name]),
    );
    return {
      rows: (page.rows as Row[]).map((r) => ({
        ...r,
        group: names.get(r.groupId as string),
      })),
      matched: page.total,
    };
  },
  async save(tenant, raw) {
    const { group, isContra, isActive, description, code, name } = raw;
    if (code && (await service.findByCode(tenant, code))) return 'existing';
    const named = (await service.groupRefs(tenant)).filter(
      (g) => g.name.toLowerCase() === group?.trim().toLowerCase(),
    );
    if (named.length === 0) throw new Error(`Group ${group} does not exist`);
    if (named.length > 1)
      throw new Error(`More than one group is named ${group}`);
    const yes = (v?: string) => v?.toLowerCase() === 'true';
    const dto = await valid(CreateLedgerDto, {
      code,
      name,
      groupId: named[0].id,
      nature: named[0].nature,
      isContra: yes(isContra),
      ...(description ? { description } : {}),
      ...flag(isActive),
    });
    await service.createFromDto(tenant, dto);
    return 'created';
  },
});

const flag = (v?: string) =>
  v ? { isActive: v.toLowerCase() !== 'false' } : {};

const hsnCodes = (service: HsnCodesService): CsvSource => ({
  async page(tenant, query, limit, offset) {
    const page = await service.findAll(tenant, { ...query, limit, offset });
    const byId = new Map(
      (await service.taxCodeRefs(tenant)).map((c) => [c.id, c.code]),
    );
    return {
      rows: (page.rows as Row[]).map((r) => ({
        ...r,
        taxCode: byId.get(r.taxCodeId as string),
      })),
      matched: page.total,
    };
  },
  async save(tenant, raw) {
    const { taxCode, isActive, ...rest } = raw;
    const kind = rest.kind?.toLowerCase();
    if (
      kind &&
      rest.code &&
      (await service.findByKindCode(tenant, kind, rest.code))
    )
      return 'existing';
    const ref = taxCode
      ? (await service.taxCodeRefs(tenant)).find(
          (c) => c.code.toLowerCase() === taxCode.toLowerCase(),
        )
      : undefined;
    if (taxCode && !ref) throw new Error(`Tax code ${taxCode} does not exist`);
    const dto = await valid(CreateHsnCodeDto, {
      ...rest,
      kind,
      taxCodeId: ref?.id,
      ...flag(isActive),
    });
    await service.createFromDto(tenant, dto);
    return 'created';
  },
});

const uqc = (service: UqcService): CsvSource => ({
  async page(tenant, query, limit, offset) {
    const page = await service.findAll(tenant, { ...query, limit, offset });
    return { rows: page.rows as Row[], matched: page.total };
  },
  async save(tenant, raw) {
    const { isActive, ...rest } = raw;
    const code = rest.code?.toUpperCase();
    if (code && (await service.findByCode(tenant, code))) return 'existing';
    const dto = await valid(CreateUqcDto, { ...rest, code, ...flag(isActive) });
    await service.createFromDto(tenant, dto);
    return 'created';
  },
});

export function csvSource(
  resource: AccountingCsvResource,
  services: {
    ledgers: LedgersService;
    parties: PartiesService;
    costCentres: CostCentresService;
    hsnCodes: HsnCodesService;
    uqc: UqcService;
    gstReturns: GstReturnsService;
  },
): CsvSource {
  switch (resource) {
    case 'ledgers':
      return ledgers(services.ledgers);
    case 'parties':
      return parties(services.parties);
    case 'cost-centres':
      return costCentres(services.costCentres);
    case 'hsn-codes':
      return hsnCodes(services.hsnCodes);
    case 'uqc':
      return uqc(services.uqc);
    case 'gst-sales-register':
      return gst(services.gstReturns, 'sales-register');
    case 'gst-purchase-register':
      return gst(services.gstReturns, 'purchase-register');
    case 'gst-gstr1':
      return gst(services.gstReturns, 'gstr1');
    case 'gst-gstr3b':
      return gst(services.gstReturns, 'gstr3b');
    case 'tally':
      throw new Error('The Tally file is not a CSV resource');
  }
}
