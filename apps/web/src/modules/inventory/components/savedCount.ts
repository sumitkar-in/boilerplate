import type { CountLine } from "../api/stock";

/** What was saved earlier, as the ticks of the list; null when the item was not counted. */
export const savedCount = (line: CountLine) =>
  line.countedQty === null
    ? null
    : Object.fromEntries(
        line.lots
          .filter((l) => Number(l.countedQty) > 0)
          .map((l) => [l.lotId, l.countedQty!]),
      );
