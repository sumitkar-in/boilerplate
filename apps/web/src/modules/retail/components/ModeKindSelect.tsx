import { useTranslation } from "react-i18next";
import { SearchableSelect } from "@boilerplate/ui-common";
import { PAYMENT_MODE_KINDS, type PaymentModeKind } from "../api/retail";

type Props = {
  value: PaymentModeKind;
  onChange: (kind: PaymentModeKind) => void;
};

export function ModeKindSelect({ value, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <SearchableSelect
      label={t("retail.pay.kind")}
      value={value}
      options={PAYMENT_MODE_KINDS.map((k) => ({
        value: k,
        label: t(`retail.pay.kinds.${k}`),
      }))}
      onValueChange={(v) => onChange(v as PaymentModeKind)}
    />
  );
}
