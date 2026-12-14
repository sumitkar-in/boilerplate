import { useTranslation } from "react-i18next";
import { MoneyDisplay } from "@boilerplate/ui-common";
import { Info } from "lucide-react";
import type { DocumentTaxPreview } from "./useTaxPreview";

type Props = { preview: DocumentTaxPreview; currency: string };

const pct = (bp: number) => `${(bp / 100).toFixed(bp % 100 === 0 ? 0 : 2)}%`;

/** The tax of the document before it is posted, split by item and by CGST / SGST / IGST. */
export function TaxPreview({ preview, currency }: Props) {
  const { t } = useTranslation();
  if (preview.error)
    return <p className="text-sm text-[var(--danger)]">{preview.error}</p>;
  if (preview.rows.length === 0) return null;
  const total = preview.rows.reduce((s, r) => s + BigInt(r.taxMinor), 0n);
  return (
    <div className="flex flex-col gap-2 rounded-md border border-[var(--border)] p-3 text-sm">
      <div className="flex items-center gap-2 font-medium">
        <Info size={16} />
        {t("accounting.documents.taxPreview")}
        <span className="text-xs font-normal text-[var(--text-muted)]">
          {t(
            preview.supply === "between"
              ? "accounting.documents.supplyBetween"
              : "accounting.documents.supplyWithin",
          )}
        </span>
      </div>
      {preview.rows.map((r) => (
        <div key={r.itemNo} className="flex flex-wrap gap-x-4 gap-y-1">
          <span className="w-16 text-[var(--text-muted)]">
            {t("accounting.documents.previewItem", { n: r.itemNo })}
          </span>
          {r.components.map((c) => (
            <span key={c.label} className="inline-flex gap-1">
              {c.label} ({pct(c.rateBp)}):
              <MoneyDisplay minorUnits={c.amountMinor} currency={currency} />
            </span>
          ))}
        </div>
      ))}
      <div className="flex justify-between border-t border-[var(--border)] pt-2 font-medium">
        <span>{t("accounting.documents.previewTotalTax")}</span>
        <MoneyDisplay minorUnits={total.toString()} currency={currency} />
      </div>
    </div>
  );
}
