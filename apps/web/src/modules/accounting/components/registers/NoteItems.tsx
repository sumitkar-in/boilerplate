import { useTranslation } from "react-i18next";
import { MoneyDisplay, MoneyInput } from "@boilerplate/ui-common";
import type { Returnable } from "../../api/notes";

type Props = {
  source: Returnable;
  amounts: Record<number, string>;
  onChange: (next: Record<number, string>) => void;
};

/** The value, without tax, to take back from each item; what is left is shown beside it. */
export function NoteItems({ source, amounts, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <>
      {source.items.map((item) => (
        <div key={item.itemNo} className="flex flex-col gap-1">
          <p className="text-sm">
            {t("accounting.registers.note.item", { number: item.itemNo })}{" "}
            {item.hsnCode} {t("accounting.registers.note.left")}{" "}
            <MoneyDisplay
              minorUnits={item.leftMinor}
              currency={source.currency}
            />
          </p>
          <MoneyInput
            label={t("accounting.registers.note.amount")}
            currency={source.currency}
            value={amounts[item.itemNo] ?? ""}
            onChange={(next) => onChange({ ...amounts, [item.itemNo]: next })}
          />
        </div>
      ))}
    </>
  );
}
