import type { Declaration } from "../api/self";

/** Form keys for one claimed item and one rent block. */
export const ITEM = "item:";
export const rentKey = (i: number, field: string) => `rent:${i}:${field}`;
export const RENT_FIELDS = [
  "fromMonth",
  "toMonth",
  "monthlyRentMinor",
  "city",
  "landlordPan",
] as const;

const text = (v: unknown) => String(v ?? "").trim();

/** One spare block beyond what is saved, for a move during the year. */
export const rentBlocks = (d: Declaration) => d.rent.length + 1;

export function initialValues(d: Declaration): Record<string, unknown> {
  return {
    regime: d.regime ?? "",
    previousIncomeMinor: d.previousIncomeMinor,
    previousTdsMinor: d.previousTdsMinor,
    ...Object.fromEntries(d.items.map((i) => [ITEM + i.code, i.declaredMinor])),
    ...Object.fromEntries(
      d.rent.flatMap((r, i) =>
        RENT_FIELDS.filter((f) => f !== "landlordPan").map((f) => [
          rentKey(i, f),
          r[f],
        ]),
      ),
    ),
  };
}

export function requestBody(
  d: Declaration,
  v: Record<string, unknown>,
  submit: boolean,
) {
  return {
    year: d.taxYear,
    submit,
    ...(text(v.regime) && { regime: v.regime }),
    previousIncomeMinor: text(v.previousIncomeMinor) || "0",
    previousTdsMinor: text(v.previousTdsMinor) || "0",
    items: d.catalogue
      .filter((c) => Number(text(v[ITEM + c.code])) > 0)
      .map((c) => ({ code: c.code, amountMinor: text(v[ITEM + c.code]) })),
    rent: Array.from({ length: rentBlocks(d) }, (_, i) => i)
      .filter((i) => text(v[rentKey(i, "monthlyRentMinor")]))
      .map((i) => ({
        ...(d.rent[i] && { id: d.rent[i].id }),
        ...Object.fromEntries(
          RENT_FIELDS.map((f) => [f, text(v[rentKey(i, f)])]).filter(
            ([f, value]) => f !== "landlordPan" || value,
          ),
        ),
      })),
  };
}
