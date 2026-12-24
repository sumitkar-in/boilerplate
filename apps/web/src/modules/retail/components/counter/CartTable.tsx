import { useTranslation } from "react-i18next";
import { EmptyState } from "@boilerplate/ui-common";
import type { Ref } from "../../api/refs";
import type { BillPreview } from "../../api/retail";
import type { CartLine } from "./cart";
import { CartRow } from "./CartRow";

type Props = {
  cart: CartLine[];
  currency: string;
  warehouseId: string;
  taxCodes: Ref[];
  preview: BillPreview | null;
  onChange: (cart: CartLine[]) => void;
};

/** The lines of the bill, edited in place; amounts and tax come from the server's preview. */
export function CartTable(p: Props) {
  const { t } = useTranslation();
  if (p.cart.length === 0)
    return <EmptyState title={t("retail.counter.emptyCart")} />;
  const taxOptions = [
    { value: "", label: t("retail.counter.noTax") },
    ...p.taxCodes.map((c) => ({
      value: c.id,
      label: c.ratePercent != null ? `${c.name} (${c.ratePercent}%)` : c.name,
    })),
  ];
  return (
    <div className="flex flex-col gap-2 [&_.ui-field]:mb-0!">
      {p.cart.map((l, idx) => (
        <CartRow
          key={l.key}
          line={l}
          currency={p.currency}
          warehouseId={p.warehouseId}
          taxOptions={taxOptions}
          taxLines={(p.preview?.taxLines ?? []).filter(
            (tl) => tl.itemNo === idx + 1,
          )}
          amountMinor={p.preview?.lines[idx]?.amountMinor}
          onEdit={(patch) =>
            p.onChange(
              p.cart.map((x) => (x.key === l.key ? { ...x, ...patch } : x)),
            )
          }
          onRemove={() => p.onChange(p.cart.filter((x) => x.key !== l.key))}
        />
      ))}
    </div>
  );
}
