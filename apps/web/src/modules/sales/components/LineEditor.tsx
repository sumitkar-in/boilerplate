import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import {
  addToCart,
  CartTable,
  ItemPicker,
  taxCodeRefs,
  useBaseCurrency,
  type CartLine,
} from "../../retail";

type Props = {
  cart: CartLine[];
  onChange: (cart: CartLine[]) => void;
  /** A purchase order is priced at what the item costs, not what it sells for. */
  buying?: boolean;
};

export function LineEditor({ cart, onChange, buying }: Props) {
  const { t } = useTranslation();
  const currency = useBaseCurrency();
  const { data: taxCodes } = useAsyncData(taxCodeRefs, t("sales.failed"));
  return (
    <div className="flex flex-col gap-2">
      <ItemPicker
        onPick={(item) =>
          onChange(
            addToCart(
              cart,
              buying
                ? { ...item, salePriceMinor: item.purchasePriceMinor }
                : item,
            ),
          )
        }
      />
      <CartTable
        cart={cart}
        currency={currency}
        warehouseId=""
        taxCodes={taxCodes ?? []}
        preview={null}
        onChange={onChange}
      />
    </div>
  );
}
