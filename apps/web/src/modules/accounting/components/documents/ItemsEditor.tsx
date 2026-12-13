import { useTranslation } from "react-i18next";
import { DocumentItemsTable, Select } from "@boilerplate/ui-common";
import { useCostCentres } from "../costCentres/useCostCentres";
import type { LedgerOption } from "../../api/documents";
import { blankItem, type FormItem } from "./useDocumentForm";

type Props = {
  items: FormItem[];
  onChange: (items: FormItem[]) => void;
  ledgers: LedgerOption[];
  currency: string;
};

/** The item lines of an invoice or expense: a ledger, an amount and an optional description each. */
export function ItemsEditor({ items, onChange, ledgers, currency }: Props) {
  const { t } = useTranslation();
  const ledgerOptions = ledgers.map((l) => ({
    value: l.id,
    label: `${l.code} ${l.name}`,
  }));

  const centres = useCostCentres();
  const natureOf = new Map(ledgers.map((l) => [l.id, l.nature]));
  const picker = (item: FormItem) => {
    const nature = natureOf.get(item.ledgerId);
    if (!centres.options.length || !nature || !centres.natures.includes(nature))
      return null;
    return (
      <div className="ps-4 max-w-sm [&_.ui-field]:mb-0!">
        <Select
          label={t("accounting.costCentres.one")}
          value={item.costCentreId ?? ""}
          options={[
            { value: "", label: t("accounting.costCentres.none") },
            ...centres.options,
          ]}
          onChange={(e) =>
            onChange(
              items.map((i) =>
                i.key === item.key
                  ? { ...i, costCentreId: e.target.value || undefined }
                  : i,
              ),
            )
          }
        />
      </div>
    );
  };

  return (
    <DocumentItemsTable
      items={items}
      onChange={onChange}
      onAddItem={() => onChange([...items, blankItem()])}
      ledgerOptions={ledgerOptions}
      currency={currency}
      ledgerLabel={t("accounting.documents.ledger")}
      amountLabel={t("accounting.documents.amount")}
      narrationLabel={t("accounting.documents.itemNarration")}
      selectLedgerPlaceholder={t("accounting.documents.selectLedger")}
      searchPlaceholder={t("accounting.documents.search")}
      removeItemAriaLabel={t("accounting.documents.removeItem")}
      addItemLabel={t("accounting.documents.addItem")}
      renderExtra={(item) => picker(item as FormItem)}
    />
  );
}
