import { useTranslation } from "react-i18next";
import { MoneyDisplay, Select, useAsyncData } from "@boilerplate/ui-common";
import { listModes } from "../../api/retail";
import { CartTable } from "../counter/CartTable";
import { ItemPicker } from "../counter/ItemPicker";
import { ON_ACCOUNT } from "./RefundFields";
import type { useExchange } from "./useExchange";

type Props = {
  exchange: ReturnType<typeof useExchange>;
  currency: string;
  warehouseId: string;
  hasParty: boolean;
  modeId: string;
  onMode: (id: string) => void;
};

/** What the customer takes instead, and the one difference to collect or give back. */
export function ExchangeSection(p: Props) {
  const { t } = useTranslation();
  const { data: modes } = useAsyncData(listModes, t("retail.failed"));
  const x = p.exchange;
  const row = (label: string, minor: bigint) => (
    <div className="flex justify-between">
      <span>{label}</span>
      <MoneyDisplay minorUnits={minor.toString()} currency={p.currency} />
    </div>
  );
  return (
    <div className="mt-3 flex flex-col gap-2">
      <ItemPicker onPick={x.add} onCode={x.addCode} />
      <CartTable
        cart={x.cart}
        currency={p.currency}
        warehouseId={p.warehouseId}
        taxCodes={x.taxCodes}
        preview={x.preview}
        onChange={x.setCart}
      />
      <Select
        label={t("retail.returns.differenceBy")}
        value={p.modeId}
        options={[
          { value: "", label: t("retail.choose") },
          ...(modes ?? [])
            .filter((m) => m.isActive)
            .map((m) => ({ value: m.id, label: m.name })),
          ...(p.hasParty
            ? [{ value: ON_ACCOUNT, label: t("retail.returns.onAccount") }]
            : []),
        ]}
        onChange={(e) => p.onMode(e.target.value)}
      />
      {row(t("retail.returns.toCollect"), x.collect)}
      {row(t("retail.returns.refund"), x.give)}
    </div>
  );
}
