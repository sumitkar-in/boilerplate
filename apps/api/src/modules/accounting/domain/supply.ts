/** How a supply is reported. The SEZ and export ones are zero-rated: with tax paid, or without it under a LUT. */
export type SupplyType = 'regular' | 'sez' | 'overseas';
export type SupplyCategory =
  | 'domestic'
  | 'sez_with_tax'
  | 'sez_without_tax'
  | 'export_with_tax'
  | 'export_without_tax'
  | 'import';

export interface Lut {
  number: string | null;
  validFrom: string | null;
  validTo: string | null;
}

/** A letter of undertaking covers a date when it has a number and the date is inside its validity. */
export const lutCovers = (lut: Lut, date: string): boolean =>
  Boolean(
    lut.number &&
    lut.validFrom &&
    lut.validTo &&
    lut.validFrom <= date &&
    date <= lut.validTo,
  );

export function supplyCategory(
  type: SupplyType,
  sale: boolean,
  date: string,
  lut: Lut,
): SupplyCategory {
  if (type === 'regular') return 'domestic';
  if (!sale) return type === 'overseas' ? 'import' : 'domestic';
  const tax = lutCovers(lut, date) ? 'without_tax' : 'with_tax';
  return `${type === 'sez' ? 'sez' : 'export'}_${tax}`;
}

export const isUntaxed = (category: SupplyCategory): boolean =>
  category.endsWith('_without_tax');
