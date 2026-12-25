import { useTranslation } from "react-i18next";
import {
  VOUCHER_KINDS,
  VOUCHER_LIST_STATUSES,
} from "@boilerplate/contracts";
import { Select } from "@boilerplate/ui-common";

type Value = { status: string; kind: string };
type Props = Value & { onChange: (next: Value) => void };

/** Status and voucher type of the voucher list. */
export function VoucherListFilters({ status, kind, onChange }: Props) {
  const { t } = useTranslation();
  const any = { value: "", label: t("accounting.ledgerFilters.all") };
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Select
        label={t("accounting.drafts.status")}
        value={status}
        options={[
          { value: "", label: t("accounting.voucherList.anyStatus") },
          ...VOUCHER_LIST_STATUSES.map((s) => ({
            value: s,
            label: t(`accounting.voucherList.statuses.${s}`),
          })),
        ]}
        onChange={(e) => onChange({ kind, status: e.target.value })}
      />
      <Select
        label={t("accounting.reports.type")}
        value={kind}
        options={[
          any,
          ...VOUCHER_KINDS.map((k) => ({
            value: k,
            label: t(`accounting.voucherTypes.kinds.${k}`),
          })),
        ]}
        onChange={(e) => onChange({ status, kind: e.target.value })}
      />
    </div>
  );
}
