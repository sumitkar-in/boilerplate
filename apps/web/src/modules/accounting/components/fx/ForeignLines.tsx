import { useTranslation } from "react-i18next";
import { Plus, Trash2 } from "lucide-react";
import { Button, MoneyInput, Select } from "@boilerplate/ui-common";
import type { LedgerOption } from "../../api/documents";

export type ForeignLine = { ledgerId: string; foreignMinor: string };

/** The invoice lines: a ledger and an amount in the invoice's currency. */
export function ForeignLines({
  lines,
  ledgers,
  currency,
  onChange,
}: {
  lines: ForeignLine[];
  ledgers: LedgerOption[];
  currency: string;
  onChange: (lines: ForeignLine[]) => void;
}) {
  const { t } = useTranslation();
  const change = (at: number, part: Partial<ForeignLine>) =>
    onChange(lines.map((l, i) => (i === at ? { ...l, ...part } : l)));
  return (
    <div className="flex flex-col gap-3">
      {lines.map((line, i) => (
        <div key={i} className="flex items-end gap-2">
          <Select
            label={t("accounting.fx.ledger")}
            value={line.ledgerId}
            options={[
              { value: "", label: t("accounting.fx.choose") },
              ...ledgers.map((l) => ({
                value: l.id,
                label: `${l.code} ${l.name}`,
              })),
            ]}
            onChange={(e) => change(i, { ledgerId: e.target.value })}
          />
          <MoneyInput
            label={t("accounting.fx.amount")}
            currency={currency}
            value={line.foreignMinor}
            onChange={(foreignMinor) => change(i, { foreignMinor })}
          />
          {lines.length > 1 && (
            <Button
              variant="ghost"
              aria-label={t("accounting.fx.removeLine")}
              onClick={() => onChange(lines.filter((_, at) => at !== i))}
            >
              <Trash2 size={16} />
            </Button>
          )}
        </div>
      ))}
      <Button
        variant="ghost"
        onClick={() =>
          onChange([...lines, { ledgerId: "", foreignMinor: "0" }])
        }
      >
        <Plus size={16} /> {t("accounting.fx.addLine")}
      </Button>
    </div>
  );
}
