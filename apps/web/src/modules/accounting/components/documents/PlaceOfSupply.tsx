import { useTranslation } from "react-i18next";
import { Input, Select } from "@boilerplate/ui-common";
import type { DocKind } from "../../api/documents";
import { useCompanyRegions } from "../tax/useRegions";
import type { useDocumentForm } from "./useDocumentForm";

type Props = { kind: DocKind; form: ReturnType<typeof useDocumentForm> };

/**
 * Place of supply decides CGST+SGST (same state) or IGST (another state). Left blank, a sale is a walk-in:
 * the buyer is taken to be in the company's own state, unless the party's tax profile says otherwise.
 */
export function PlaceOfSupply({ kind, form: f }: Props) {
  const { t } = useTranslation();
  const regions = useCompanyRegions();
  const sale =
    kind === "sales" || kind === "sales_return" || kind === "income";
  const label = t(
    sale
      ? "accounting.documents.placeOfSupply"
      : "accounting.documents.counterpartyJurisdiction",
  );
  return (
    <div className="flex flex-col gap-1 rounded-md border border-border p-3">
      {regions.options.length > 0 ? (
        <Select
          label={label}
          value={f.counterpartyJurisdiction}
          options={[
            {
              value: "",
              label: t(
                sale
                  ? "accounting.documents.placeWalkIn"
                  : "accounting.tax.selectState",
              ),
            },
            ...regions.options,
          ]}
          onChange={(e) => f.setCounterpartyJurisdiction(e.target.value)}
        />
      ) : (
        <Input
          label={label}
          value={f.counterpartyJurisdiction}
          maxLength={32}
          onChange={(e) => f.setCounterpartyJurisdiction(e.target.value)}
        />
      )}
      {sale && (
        <p className="text-xs text-muted-foreground">
          {t("accounting.documents.placeOfSupplyHint")}
        </p>
      )}
      {regions.options.length === 0 && (
        <p className="text-xs text-muted-foreground">
          {t("accounting.documents.placeNoRegionList")}
        </p>
      )}
    </div>
  );
}
