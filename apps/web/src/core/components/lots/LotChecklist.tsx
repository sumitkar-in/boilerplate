import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@boilerplate/ui-common";

export type ChecklistLot = {
  lotId: string;
  lotNo: string;
  imei2?: string | null;
  /** The most that can be chosen; also what a tick chooses. */
  max: string;
};

type Props = {
  lots: ChecklistLot[];
  /** Serial and IMEI units are ticked; batches take a quantity. */
  single: boolean;
  /** Chosen quantity by lot; a lot not chosen has no entry. */
  value: Record<string, string>;
  onChange: (value: Record<string, string>) => void;
};

const same = (code: string, l: ChecklistLot) =>
  [l.lotNo, l.imei2].some((n) => n?.toLowerCase() === code.toLowerCase());

/** Chooses units or batches from a list, by ticking or by scanning their numbers. */
export function LotChecklist({ lots, single, value, onChange }: Props) {
  const { t } = useTranslation();
  const [code, setCode] = useState("");
  const [unknown, setUnknown] = useState("");
  const set = (l: ChecklistLot, quantity: string) => {
    const next = { ...value };
    if (quantity) next[l.lotId] = quantity;
    else delete next[l.lotId];
    onChange(next);
  };
  const scan = () => {
    const typed = code.trim();
    if (!typed) return;
    const found = lots.find((l) => same(typed, l));
    if (found) set(found, found.max);
    setUnknown(found ? "" : typed);
    setCode("");
  };
  return (
    <div className="flex flex-col gap-2 rounded-md border border-[var(--border)] p-2">
      <Input
        label={t("lots.check.scan", {
          got: Object.keys(value).length,
          of: lots.length,
        })}
        value={code}
        error={unknown ? t("lots.check.unknown", { code: unknown }) : undefined}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          scan();
        }}
      />
      <ul className="max-h-48 overflow-y-auto">
        {lots.map((l) => (
          <li key={l.lotId} className="flex items-center gap-2 py-1 text-sm">
            <input
              type="checkbox"
              id={`lot-${l.lotId}`}
              checked={l.lotId in value}
              onChange={(e) => set(l, e.target.checked ? l.max : "")}
            />
            <label htmlFor={`lot-${l.lotId}`} className="flex-1">
              {[l.lotNo, l.imei2].filter(Boolean).join(" / ")}
            </label>
            {!single && (
              <input
                className="ui-input w-24"
                aria-label={t("lots.check.quantityOf", { lot: l.lotNo })}
                inputMode="decimal"
                value={value[l.lotId] ?? ""}
                placeholder={l.max}
                onChange={(e) => set(l, e.target.value)}
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
