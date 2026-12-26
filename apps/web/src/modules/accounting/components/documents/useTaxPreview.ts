import { useEffect, useState } from "react";
import { previewTax } from "../../api/tax";
import type { DocKind } from "../../api/documents";
import type { useDocumentForm } from "./useDocumentForm";

export type PreviewRow = {
  itemNo: number;
  baseMinor: string;
  taxMinor: string;
  components: Array<{ label: string; rateBp: number; amountMinor: string }>;
};
export type DocumentTaxPreview = {
  rows: PreviewRow[];
  supply: "within" | "between" | null;
  error: string | null;
};

const DEBOUNCE_MS = 400;
const NONE: DocumentTaxPreview = { rows: [], supply: null, error: null };

/** Previews the tax of the document as typed, per item and component, without posting anything. */
export function useTaxPreview(
  kind: DocKind,
  f: ReturnType<typeof useDocumentForm>,
  currency: string,
): DocumentTaxPreview {
  const [state, setState] = useState<DocumentTaxPreview>(NONE);
  const place = f.counterpartyJurisdiction.trim();
  const entry = kind === "expense" || kind === "income";
  const party = entry && f.paidMode === "now" ? "" : f.partyId;
  const wanted = f.hasTax && (party !== "" || place !== "");
  const itemsKey = JSON.stringify(
    f.items.map((i) => [i.taxCodeId, i.amountMinor]),
  );

  useEffect(() => {
    if (!wanted) return;
    let live = true;
    const timer = setTimeout(async () => {
      const groups = new Map<string, number[]>();
      f.items.forEach((item, idx) => {
        if (!item.taxCodeId || BigInt(item.amountMinor || "0") <= 0n) return;
        groups.set(item.taxCodeId, [
          ...(groups.get(item.taxCodeId) ?? []),
          idx,
        ]);
      });
      try {
        const results = await Promise.all(
          [...groups].map(async ([taxCodeId, idxs]) => ({
            idxs,
            res: await previewTax({
              taxCodeId,
              date: f.date,
              currency,
              priceInclusive: f.priceInclusive,
              ...(f.branchId && { branchId: f.branchId }),
              ...(party && { partyId: party }),
              ...(place && { customerJurisdiction: place }),
              lines: idxs.map((i) => ({ amountMinor: f.items[i].amountMinor })),
            }),
          })),
        );
        if (!live) return;
        const rows = results
          .flatMap(({ idxs, res }) =>
            idxs.map((itemIdx, n): PreviewRow => {
              const l = res.lines[n];
              const labels = new Map(
                res.rates.map((r) => [r.component, r.label]),
              );
              return {
                itemNo: itemIdx + 1,
                baseMinor: l.baseMinor,
                taxMinor: l.taxMinor,
                components: l.components.map((c) => ({
                  label: labels.get(c.component) || c.component,
                  rateBp: c.rateBp,
                  amountMinor: c.amountMinor,
                })),
              };
            }),
          )
          .sort((a, b) => a.itemNo - b.itemNo);
        setState({ rows, supply: results[0]?.res.supply ?? null, error: null });
      } catch (e) {
        if (live)
          setState({
            rows: [],
            supply: null,
            error: e instanceof Error ? e.message : String(e),
          });
      }
    }, DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    wanted,
    itemsKey,
    f.date,
    f.branchId,
    f.priceInclusive,
    party,
    place,
    currency,
  ]);

  return wanted ? state : NONE;
}
