import { gstinProblem } from '../../../core/common/gstin';
import type { JurisdictionPackData } from '../rules/presets/jurisdictions';

/** Why a jurisdiction code is not allowed under a country's pack, or null when it is. */
export function regionProblem(
  pack: JurisdictionPackData | undefined,
  code: string,
): string | null {
  if (!pack) return null;
  if (pack.regions.some((r) => r.code === code)) return null;
  return `Jurisdiction ${code} is not a ${pack.regionLabel.toLowerCase()} of ${pack.countryName}`;
}

/** Why a tax registration number is not allowed for a region under a country's pack, or null when it is. */
export function taxIdProblem(
  pack: JurisdictionPackData | undefined,
  regionCode: string | null,
  taxId: string,
): string | null {
  if (!pack?.taxId) return null;
  const { name, pattern } = pack.taxId;
  if (!new RegExp(pattern).test(taxId)) return `That is not a valid ${name}`;
  if (!regionCode)
    return `Choose the ${pack.regionLabel.toLowerCase()} of the ${name}`;
  return taxId.startsWith(regionCode)
    ? gstinProblem(taxId)
    : `The ${name} must start with the ${pack.regionLabel.toLowerCase()} code ${regionCode}`;
}

/** Text a user can search a region by: code, name, abbreviation and every alias. */
export const regionSearchText = (r: JurisdictionPackData['regions'][number]) =>
  [r.code, r.name, r.abbreviation, ...r.aliases].join(' ').toLowerCase();
