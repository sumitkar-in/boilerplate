import {
  blankLot,
  lotBody,
  isSingleUnit,
  type ItemTracking,
  type LotRow,
} from "../../../core/lots";

export type StockLine = {
  itemId: string;
  warehouseId: string;
  quantity: string;
  unitCostMinor: string;
  /** How the chosen item is tracked; set when the item is picked. */
  tracking: ItemTracking;
  hasExpiry: boolean;
  /** Goods coming in: the lots, each with its own quantity. */
  lots: LotRow[];
  /** Goods going out: the lot taken from. */
  lotId: string;
};
export const blankLine = (warehouseId = ""): StockLine => ({
  itemId: "",
  warehouseId,
  quantity: "",
  unitCostMinor: "",
  tracking: "none",
  hasExpiry: false,
  lots: [blankLot()],
  lotId: "",
});

/** Stock coming in names the lot; stock going out picks an existing one. An adjustment goes by its sign. */
export const isIncoming = (type: string, line: StockLine) =>
  type === "opening" ||
  type === "receipt" ||
  (type === "adjustment" && !line.quantity.trim().startsWith("-"));

/** The API lines of the screen's lines: a tracked line coming in becomes one line per lot. */
export function toApiLines(type: string, lines: StockLine[]) {
  return lines.flatMap((l) => {
    const base = {
      itemId: l.itemId,
      warehouseId: l.warehouseId,
      unitCostMinor: l.unitCostMinor.trim() || undefined,
    };
    if (l.tracking === "none")
      return [{ ...base, quantity: l.quantity.trim() }];
    if (
      type === "adjustment"
        ? !l.quantity.trim().startsWith("-")
        : isIncoming(type, l)
    )
      return l.lots.map((r) => ({
        ...base,
        quantity: isSingleUnit(l.tracking) ? "1" : r.quantity.trim(),
        lot: lotBody(r),
      }));
    return [{ ...base, quantity: l.quantity.trim(), lotId: l.lotId }];
  });
}
