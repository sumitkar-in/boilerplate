import { useTranslation } from "react-i18next";
import { Input, MoneyInput, Switch } from "@boilerplate/ui-common";
import type { RetailSettings } from "../api/retail";

type Props = {
  form: RetailSettings;
  currency: string;
  set: (patch: Partial<RetailSettings>) => void;
};

export function LoyaltySettings({ form, currency, set }: Props) {
  const { t } = useTranslation();
  return (
    <div className="mt-3 flex flex-col gap-2">
      <Switch
        checked={form.loyaltyEnabled}
        onChange={(v) => set({ loyaltyEnabled: v })}
        label={t("retail.settings.loyalty")}
      />
      {form.loyaltyEnabled && (
        <div className="grid grid-cols-2 gap-3">
          <MoneyInput
            label={t("retail.settings.earnPer")}
            currency={currency}
            value={form.loyaltyEarnPerMinor}
            onChange={(v) => set({ loyaltyEarnPerMinor: v })}
          />
          <MoneyInput
            label={t("retail.settings.pointValue")}
            currency={currency}
            value={form.loyaltyPointValueMinor}
            onChange={(v) => set({ loyaltyPointValueMinor: v })}
          />
          <Input
            type="number"
            min={1}
            label={t("retail.settings.minRedeem")}
            value={form.loyaltyMinRedeem}
            onChange={(e) =>
              set({ loyaltyMinRedeem: Number(e.target.value) || 1 })
            }
          />
          <Input
            type="number"
            min={1}
            label={t("retail.settings.expiryDays")}
            value={form.loyaltyExpiryDays ?? ""}
            onChange={(e) =>
              set({
                loyaltyExpiryDays: e.target.value
                  ? Number(e.target.value)
                  : null,
              })
            }
          />
        </div>
      )}
    </div>
  );
}
