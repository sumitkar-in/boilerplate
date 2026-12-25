import { apiFetch } from "../../../core/api-client";
import { rowFor, type PurchaseRow } from "../components/purchaseRow";
import { searchItems } from "./refs";

type Scan = {
  supplier: string;
  billNo: string;
  date: string;
  lines: Array<{
    description: string;
    quantity: string;
    unitCostMinor: string;
  }>;
};

export type Filled = {
  supplier: string;
  billNo: string;
  date: string;
  rows: PurchaseRow[];
  /** Lines of the bill that name no single item: the user adds them. */
  unmatched: string[];
};

/** Reads a photo of the bill and matches its lines to items. Nothing is saved. */
export async function scanBill(file: File): Promise<Filled> {
  const body = new FormData();
  body.append("file", file);
  const scan = await apiFetch<Scan>("/retail/ai/scan-bill", {
    method: "POST",
    body,
  });
  const rows: PurchaseRow[] = [];
  const unmatched: string[] = [];
  for (const line of scan.lines) {
    const found = (await searchItems(line.description)).filter(
      (i) => i.isStocked,
    );
    if (found.length !== 1) {
      unmatched.push(
        [line.description, line.quantity].filter(Boolean).join(" × "),
      );
      continue;
    }
    const row = rowFor(found[0]);
    rows.push({
      ...row,
      quantity: line.quantity || row.quantity,
      unitCostMinor: line.unitCostMinor || row.unitCostMinor,
    });
  }
  return { ...scan, rows, unmatched };
}
