import { chosenTotal } from "../../../core/lots";

/** What arrived and what is missing, by lot. What is in neither stays in transit. */
export type GrnUnits = {
  got: Record<string, string>;
  short: Record<string, string>;
};
export const NONE: GrnUnits = { got: {}, short: {} };

/** The GRN line of a tracked item: its lots, and the line as their sum. */
export function unitLine(itemId: string, units: GrnUnits = NONE) {
  const ids = new Set([...Object.keys(units.got), ...Object.keys(units.short)]);
  const short = chosenTotal(units.short);
  return {
    itemId,
    receivedQty: chosenTotal(units.got),
    shortQty: short === "0" ? undefined : short,
    lots: [...ids].map((lotId) => ({
      lotId,
      receivedQty: units.got[lotId]?.trim() || "0",
      shortQty: units.short[lotId]?.trim() || undefined,
    })),
  };
}
