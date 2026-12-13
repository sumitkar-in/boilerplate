import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  Checkbox,
  Input,
  SearchableSelect,
  Select,
  useAsyncData,
} from "@boilerplate/ui-common";
import { listTaxCodes } from "../../api/tax";
import type { DocKind } from "../../api/documents";
import { useCompanyRegions } from "../tax/useRegions";
import type { useDocumentForm } from "./useDocumentForm";

type Props = { kind: DocKind; form: ReturnType<typeof useDocumentForm> };

const NO_TAX = "";

/** Tax code per item, whether prices include tax, and the supplier's jurisdiction for an expense paid now. */
export function DocumentTaxFields({ kind, form: f }: Props) {
  const { t } = useTranslation();
  const load = useCallback(
    () => listTaxCodes({ limit: 500, offset: 0, sortBy: "code" }),
    [],
  );
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  const regions = useCompanyRegions();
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
      {f.hasTax && (
        <div className="flex flex-wrap items-end gap-4">
          <Checkbox
            label={t("accounting.documents.priceInclusive")}
            checked={f.priceInclusive}
            onChange={(e) => f.setPriceInclusive(e.target.checked)}
          />
          {kind === "expense" &&
            f.paidMode === "now" &&
            (regions.options.length > 0 ? (
              <SearchableSelect
                label={t("accounting.documents.counterpartyJurisdiction")}
                value={f.counterpartyJurisdiction}
                options={regions.options}
                placeholder={t("accounting.tax.selectState")}
                searchPlaceholder={t("accounting.documents.search")}
                onValueChange={f.setCounterpartyJurisdiction}
              />
            ) : (
              <Input
                label={t("accounting.documents.counterpartyJurisdiction")}
                value={f.counterpartyJurisdiction}
                maxLength={32}
                onChange={(e) => f.setCounterpartyJurisdiction(e.target.value)}
              />
            ))}
        </div>
      )}
    </div>
  );
}
