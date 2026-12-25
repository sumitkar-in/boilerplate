import { useTranslation } from "react-i18next";
import { MoneyInput, Select } from "@boilerplate/ui-common";
import { LotPicker } from "../../../core/components/lots/LotPicker";
import type { SalesDocument } from "../api";
import type { useConvert } from "./useConvert";

type Props = { doc: SalesDocument; form: ReturnType<typeof useConvert> };

/** What a bill needs beyond the document: the warehouse, lots and what was paid. */
export function ConvertStock({ doc, form }: Props) {
  const { t } = useTranslation();
  return (
    <>
      <Select
        label={t("sales.warehouse")}
        value={form.warehouseId}
        options={[
          { value: "", label: t("sales.defaultWarehouse") },
          ...form.warehouses.map((w) => ({ value: w.id, label: w.name })),
        ]}
        onChange={(e) => form.setWarehouse(e.target.value)}
      />
      {form.tracked.map(({ line, lineNo }) => (
        <div key={lineNo}>
          <p className="text-sm font-medium">{line.item}</p>
          <LotPicker
            itemId={line.itemId}
            warehouseId={form.warehouseId}
            value={form.lots[lineNo] ?? ""}
            onChange={(lotId) =>
              form.setLots({ ...form.lots, [lineNo]: lotId })
            }
          />
        </div>
      ))}
      <p className="text-sm text-[var(--text-muted)]">{t("sales.payHint")}</p>
      {form.modes.map((m) => (
        <MoneyInput
          key={m.id}
          label={m.name}
          currency={doc.currency}
          value={form.paid[m.id] ?? "0"}
          onChange={(v) => form.setPaid({ ...form.paid, [m.id]: v })}
        />
      ))}
    </>
  );
}
