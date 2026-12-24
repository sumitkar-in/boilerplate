import { useTranslation } from "react-i18next";
import {
  MoneyDisplay,
  Select,
  useAsyncData,
} from "@boilerplate/ui-common";
import { listModes } from "../../api/retail";

/** On the customer account instead of a payment mode. */
export const ON_ACCOUNT = "account";

/** How the money goes back: from a payment mode (up to what was paid), the rest to the customer account. */
export function RefundFields({
  modeId,
  hasParty,
  refundMinor,
  accountMinor,
  currency,
  onMode,
}: {
  modeId: string;
  hasParty: boolean;
  refundMinor: string;
  accountMinor: string;
  currency: string;
  onMode: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { data: modes } = useAsyncData(listModes, t("retail.failed"));
  const row = (label: string, minor: string) => (
    <div className="flex justify-between">
      <span>{label}</span>
      <MoneyDisplay minorUnits={minor} currency={currency} />
    </div>
  );
  return (
    <div className="mt-3 flex flex-col gap-1">
      <Select
        label={t("retail.returns.refundBy")}
        value={modeId}
        options={[
          { value: "", label: t("retail.choose") },
          ...(modes ?? [])
            .filter((m) => m.isActive)
            .map((m) => ({ value: m.id, label: m.name })),
          ...(hasParty
            ? [{ value: ON_ACCOUNT, label: t("retail.returns.onAccount") }]
            : []),
        ]}
        onChange={(e) => onMode(e.target.value)}
      />
      {row(t("retail.returns.refund"), refundMinor)}
      {hasParty && row(t("retail.returns.onAccount"), accountMinor)}
    </div>
  );
}
