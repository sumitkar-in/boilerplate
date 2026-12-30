import { useTranslation } from "react-i18next";
import { Checkbox } from "@boilerplate/ui-common";
import type { DocKind } from "../../api/documents";
import { AddsToInvoiceField } from "./AddsToInvoiceField";
import { DocumentTaxFields } from "./DocumentTaxFields";
import { StockReturnEditor } from "./StockReturnEditor";
import { SuggestAccount } from "./SuggestAccount";
import { WithholdingField } from "./WithholdingField";
import { canRoundOff, type useDocumentForm } from "./useDocumentForm";

type Props = {
  kind: DocKind;
  form: ReturnType<typeof useDocumentForm>;
  currency: string;
};

/** What follows the items of a document: tax, rounding, tax at source and stock coming back. */
export function DocumentExtras({ kind, form: f, currency }: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      {kind === "expense" && (
        <SuggestAccount items={f.items} onChange={f.setItems} />
      )}
      <DocumentTaxFields kind={kind} form={f} currency={currency} />
      {kind === "sales" && (
        <AddsToInvoiceField
          partyId={f.partyId}
          value={f.addsToInvoiceId}
          onChange={f.setAddsTo}
        />
      )}
      {canRoundOff(kind) && (
        <Checkbox
          label={t("accounting.documents.roundOff")}
          checked={f.roundOff}
          onChange={(e) => f.setRoundOff(e.target.checked)}
        />
      )}
      {f.needsParty &&
        kind !== "income" &&
        kind !== "sales_return" &&
        kind !== "purchase_return" && (
          <WithholdingField
            kind={kind === "sales" ? "tcs" : "tds"}
            partyId={f.partyId}
            value={f.withholdingSection}
            onChange={f.setWithholdingSection}
          />
        )}
      {(kind === "sales_return" || kind === "purchase_return") && (
        <StockReturnEditor
          direction={kind === "sales_return" ? "in" : "out"}
          items={f.stockItems}
          currency={currency}
          onChange={f.setStockItems}
        />
      )}
    </div>
  );
}
