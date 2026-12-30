import { useTranslation } from "react-i18next";
import { Plus, Trash2 } from "lucide-react";
import { Button, Input, MoneyInput, Select } from "@boilerplate/ui-common";
import type { FxInvoiceBody } from "../../api/fx";
import type { LedgerOption } from "../../api/documents";

export type ForeignLine = FxInvoiceBody["items"][number];

const GST_FIELDS = ["hsnCode", "unitCode", "quantity"] as const;

/** The invoice lines: a ledger and an amount in the invoice's currency. */
export function ForeignLines({
  lines,
  ledgers,
  currency,
  taxCodes,
  onChange,
}: {
  lines: ForeignLine[];
  ledgers: LedgerOption[];
  currency: string;
  /** For an import on which we pay the tax ourselves; empty for a sale. */
  taxCodes: Array<{ id: string; code: string; name: string }>;
  onChange: (lines: ForeignLine[]) => void;
}) {
  const { t } = useTranslation();
  const change = (at: number, part: Partial<ForeignLine>) =>
    onChange(lines.map((l, i) => (i === at ? { ...l, ...part } : l)));
  return (
    <div className="flex flex-col gap-3">
      {lines.map((line, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2">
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
          {GST_FIELDS.map((field) => (
            <Input
              key={field}
              label={t(`accounting.documents.${field}`, { n: i + 1 })}
              value={line[field] ?? ""}
              onChange={(e) =>
                change(i, { [field]: e.target.value.trim() || undefined })
              }
            />
          ))}
          {taxCodes.length > 0 && (
            <Select
              label={t("accounting.fx.reverseChargeTax")}
              value={line.taxCodeId ?? ""}
              options={[
                { value: "", label: t("accounting.documents.noTax") },
                ...taxCodes.map((c) => ({
                  value: c.id,
                  label: `${c.code} ${c.name}`,
                })),
              ]}
              onChange={(e) =>
                change(i, { taxCodeId: e.target.value || undefined })
              }
            />
          )}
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
