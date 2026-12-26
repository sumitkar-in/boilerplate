import { useTranslation } from "react-i18next";
import { DocumentItemsTable } from "@boilerplate/ui-common";
import type { LedgerOption } from "../../api/documents";
import { blankRow } from "./useVoucherEntry";
import type { EntryRow } from "./voucherLines";
import { CostCentreAllocator } from "../costCentres/CostCentreAllocator";
import {
  useCostCentres,
  useCostTemplates,
} from "../costCentres/useCostCentres";
import { withDefaultShares } from "../costCentres/defaultShares";

type Props = {
  rows: EntryRow[];
  onChange: (rows: EntryRow[]) => void;
  ledgers: LedgerOption[];
  currency: string;
  amountLabel: string;
};

/** A list of ledger and amount rows (the shared items table, so it looks like the invoice form). */
export function EntryItems({
  rows,
  onChange,
  ledgers,
  currency,
  amountLabel,
}: Props) {
  const { t } = useTranslation();
  const { options, natures } = useCostCentres();
  const natureOf = new Map(ledgers.map((l) => [l.id, l.nature]));
  const templates = useCostTemplates();
  const defaultFor = (ledgerId: string) => {
    const ledger = ledgers.find((l) => l.id === ledgerId);
    const centre = ledger?.defaultCostCentreId;
    return ledger &&
      natures.includes(ledger.nature) &&
      options.some((o) => o.value === centre)
      ? (centre ?? undefined)
      : undefined;
  };
  const change = (next: EntryRow[]) =>
    onChange(withDefaultShares(next, rows, defaultFor));
  const allocator = (row: EntryRow) => {
    const nature = natureOf.get(row.ledgerId);
    if (options.length === 0 || !nature || !natures.includes(nature))
      return null;
    return (
      <CostCentreAllocator
        shares={row.costCentres ?? []}
        lineMinor={row.amountMinor}
        currency={currency}
        options={options}
        templates={templates}
        onChange={(costCentres) =>
          onChange(
            rows.map((r) => (r.key === row.key ? { ...r, costCentres } : r)),
          )
        }
      />
    );
  };
  return (
    <DocumentItemsTable
      items={rows}
      onChange={change as (items: EntryRow[]) => void}
      onAddItem={() => onChange([...rows, blankRow()])}
      ledgerOptions={ledgers.map((l) => ({
        value: l.id,
        label: `${l.code} ${l.name}`,
      }))}
      currency={currency}
      ledgerLabel={t("accounting.documents.ledger")}
      amountLabel={amountLabel}
      narrationLabel={t("accounting.documents.itemNarration")}
      selectLedgerPlaceholder={t("accounting.documents.selectLedger")}
      searchPlaceholder={t("accounting.documents.search")}
      removeItemAriaLabel={t("accounting.documents.removeItem")}
      addItemLabel={t("accounting.documents.addItem")}
      renderExtra={(item) => allocator(item as EntryRow)}
    />
  );
}
