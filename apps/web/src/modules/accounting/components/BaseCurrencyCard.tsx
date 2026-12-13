import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CURRENCY_EXPONENTS } from "@boilerplate/contracts";
import { BaseCurrencySelectorCard, useToast } from "@boilerplate/ui-common";
import { setBaseCurrency } from "../api";

const OPTIONS = Object.keys(CURRENCY_EXPONENTS).map((c) => ({
  label: c,
  value: c,
}));

type Props = {
  current: string | null;
  canConfigure: boolean;
  onChanged: () => void;
};

/** The one currency of the books. Set before the first voucher; the database locks it after that. */
export function BaseCurrencyCard({ current, canConfigure, onChanged }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  async function save(currency: string) {
    setBusy(true);
    try {
      await setBaseCurrency(currency);
      showToast(t("accounting.periods.currencySaved"), "success");
      onChanged();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <BaseCurrencySelectorCard
      current={current}
      canConfigure={canConfigure}
      currencyOptions={OPTIONS}
      busy={busy}
      title={t("accounting.periods.currencyTitle")}
      currentText={
        current
          ? t("accounting.periods.currencyIs", { currency: current })
          : undefined
      }
      emptyText={t("accounting.periods.currencyNone")}
      currencyLabel={t("accounting.periods.currency")}
      saveLabel={t("accounting.periods.currencySave")}
      warningText={t("accounting.periods.currencyWarning")}
      onSave={save}
    />
  );
}
