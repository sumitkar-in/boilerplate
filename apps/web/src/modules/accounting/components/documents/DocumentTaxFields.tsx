import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Checkbox, Select, useAsyncData } from "@boilerplate/ui-common";
import { listTaxCodes } from "../../api/tax";
import type { DocKind } from "../../api/documents";
import { PlaceOfSupply } from "./PlaceOfSupply";
import { ItemGstFields } from "./ItemGstFields";
import { TaxPreview } from "./TaxPreview";
import { useTaxPreview } from "./useTaxPreview";
import { isBuying, type useDocumentForm } from "./useDocumentForm";

type Props = {
  kind: DocKind;
  form: ReturnType<typeof useDocumentForm>;
  currency: string;
};

const NO_TAX = "";

/** Tax code per item, whether prices include tax, and the supplier's jurisdiction for an expense paid now. */
export function DocumentTaxFields({ kind, form: f, currency }: Props) {
  const { t } = useTranslation();
  const preview = useTaxPreview(kind, f, currency);
  const load = useCallback(
    () => listTaxCodes({ limit: 500, offset: 0, sortBy: "code" }),
    [],
  );
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  const showPlace =
    kind === "sales" ||
    kind === "sales_return" ||
    ((kind === "expense" || kind === "income") && f.paidMode === "now");
  const codes = (data?.rows ?? []).filter((c) => c.isActive);
  if (codes.length === 0) return null;
  const options = [
    { value: NO_TAX, label: t("accounting.documents.noTax") },
    ...codes.map((c) => ({ value: c.id, label: `${c.code} ${c.name}` })),
  ];
  const setCode = (key: number, taxCodeId: string) =>
    f.setItems(
      f.items.map((i) =>
        i.key === key ? { ...i, taxCodeId: taxCodeId || undefined } : i,
      ),
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-4">
        {f.items.map((item, index) => (
          <Select
            key={item.key}
            label={t("accounting.documents.taxOfItem", { n: index + 1 })}
            value={item.taxCodeId ?? NO_TAX}
            options={options}
            onChange={(e) => setCode(item.key, e.target.value)}
          />
        ))}
      </div>
      {f.hasTax && <ItemGstFields form={f} />}
      {f.hasTax && showPlace && <PlaceOfSupply kind={kind} form={f} />}
      {f.hasTax && (
        <div className="flex flex-wrap items-end gap-4">
          <Checkbox
            label={t("accounting.documents.priceInclusive")}
            checked={f.priceInclusive}
            onChange={(e) => f.setPriceInclusive(e.target.checked)}
          />
          {isBuying(kind) && (
            <Checkbox
              label={t("accounting.documents.reverseCharge")}
              checked={f.reverseCharge}
              onChange={(e) => f.setReverseCharge(e.target.checked)}
            />
          )}
        </div>
      )}
      {f.hasTax && <TaxPreview preview={preview} currency={currency} />}
    </div>
  );
}
