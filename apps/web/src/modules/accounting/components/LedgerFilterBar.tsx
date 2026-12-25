import { useTranslation } from "react-i18next";
import { VOUCHER_DRAFT_KINDS } from "@boilerplate/contracts";
import { Input, Select } from "@boilerplate/ui-common";
import type { LedgerFilters } from "../api";

type Props = { value: LedgerFilters; onChange: (next: LedgerFilters) => void };

/** Narrows the lines listed. Balances stay those of the whole ledger. */
export function LedgerFilterBar({ value, onChange }: Props) {
  const { t } = useTranslation();
  const set = (patch: Partial<LedgerFilters>) =>
    onChange({ ...value, ...patch });
  return (
    <div className="flex flex-wrap items-end gap-3 px-4 py-2">
      <Input
        label={t("accounting.ledgerFilters.find")}
        maxLength={64}
        value={value.find ?? ""}
        onChange={(e) => set({ find: e.target.value || undefined })}
      />
      <Select
        label={t("accounting.reports.type")}
        value={value.kind ?? ""}
        options={[
          { value: "", label: t("accounting.ledgerFilters.all") },
          ...VOUCHER_DRAFT_KINDS.map((k) => ({
            value: k,
            label: t(`accounting.voucherTypes.kinds.${k}`),
          })),
        ]}
        onChange={(e) => set({ kind: e.target.value || undefined })}
      />
      <Select
        label={t("accounting.ledgerActions.side")}
        value={value.side ?? ""}
        options={[
          { value: "", label: t("accounting.ledgerFilters.all") },
          { value: "debit", label: t("accounting.chart.debit") },
          { value: "credit", label: t("accounting.chart.credit") },
        ]}
        onChange={(e) =>
          set({ side: (e.target.value || undefined) as LedgerFilters["side"] })
        }
      />
      <label className="flex flex-row! items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={value.reversed === "hide"}
          onChange={(e) =>
            set({ reversed: e.target.checked ? "hide" : undefined })
          }
        />
        {t("accounting.ledgerFilters.hideReversed")}
      </label>
    </div>
  );
}
