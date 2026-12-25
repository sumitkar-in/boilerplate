import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData, useToast } from "@boilerplate/ui-common";
import { printReceipt } from "../../printing/printer";
import { useIdempotentKey } from "../../../../core/hooks/useIdempotentKey";
import { lookupCode, taxCodeRefs, type ItemRef } from "../../api/refs";
import { previewBill, type BillPreview } from "../../api/retail";
import { createExchange, type ReturnBody } from "../../api/returns";
import {
  addToCart,
  cartReady,
  toBillLines,
  type CartLine,
} from "../counter/cart";
import { useServerTotals } from "../useServerTotals";

const least = (...v: bigint[]) => v.reduce((a, b) => (b < a ? b : a));

/** The goods going out in an exchange, and what money changes hands. The server checks it all again. */
export function useExchange(
  id: string,
  date: string,
  returnMinor: string,
  refundableMinor: string,
) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const keyFor = useIdempotentKey("exchange");
  const { data: taxCodes } = useAsyncData(taxCodeRefs, t("retail.failed"));
  const [cart, setCart] = useState<CartLine[]>([]);
  const [inclusive, setInclusive] = useState(false);
  const [saving, setSaving] = useState(false);

  const bill = useCallback(
    () => ({
      billDate: date,
      priceInclusive: inclusive,
      lines: toBillLines(cart),
    }),
    [date, inclusive, cart],
  );
  const load = useCallback((key: string) => previewBill(JSON.parse(key)), []);
  const preview = useServerTotals(
    cartReady(cart) ? JSON.stringify(bill()) : null,
    load,
  ) as BillPreview | null;

  const add = useCallback(
    (item: ItemRef, lotId?: string) => {
      if (item.priceIncludesTax) setInclusive(true);
      setCart((c) => addToCart(c, item, lotId));
    },
    [setCart],
  );
  const addCode = async (code: string) => {
    const { item, lot } = await lookupCode(code);
    if (item) add(item, lot?.lotId);
    else showToast(t("retail.counter.unknownCode", { code }), "error");
  };

  const back = BigInt(returnMinor);
  const out = BigInt(preview?.totalMinor ?? "0");
  const cap = BigInt(refundableMinor);
  const applied = least(back, out, cap);
  const collect = preview ? out - applied : 0n;
  const give = preview ? least(back - applied, cap - applied) : 0n;

  /** `modeId` empty leaves the difference on the customer account. */
  async function submit(
    body: Pick<ReturnBody, "returnDate" | "reason" | "lines">,
    modeId: string,
  ) {
    const money = (minor: bigint) =>
      minor > 0n && modeId ? [{ modeId, amountMinor: minor.toString() }] : [];
    const request = {
      ...body,
      bill: bill(),
      payments: money(collect),
      refunds: money(give),
    };
    setSaving(true);
    try {
      const done = await createExchange(id, {
        ...request,
        idempotencyKey: keyFor(request),
      });
      showToast(
        t("retail.returns.exchanged", {
          number: done.returnNumber,
          bill: done.billNumber,
        }),
        "success",
      );
      // The drawer is opened by hand: an exchange may hand cash back as well as take it.
      void printReceipt(done.billId, true);
      return true;
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("retail.failed"), "error");
      return false;
    } finally {
      setSaving(false);
    }
  }

  return {
    cart,
    setCart,
    add,
    addCode,
    preview,
    taxCodes: taxCodes ?? [],
    collect,
    give,
    ready: !!preview && !saving,
    submit,
  };
}
