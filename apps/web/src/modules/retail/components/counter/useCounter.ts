import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";
import { useIdempotentKey } from "../../../../core/hooks/useIdempotentKey";
import {
  createBill,
  previewBill,
  type Bill,
  type BillPreview,
} from "../../api/retail";
import { cartReady, toBillLines, type CartLine } from "./cart";

/** Wait this long after the last change before asking the server for the totals. */
const PREVIEW_DELAY_MS = 300;
const today = () => new Date().toISOString().slice(0, 10);

/** The state of the counter: the cart, the live totals from the server, the payments, and posting the bill. */
export function useCounter(
  onPosted: (bill: Bill) => void,
  warehouseId?: string,
) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const keyFor = useIdempotentKey("bill");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [partyId, setPartyId] = useState("");
  const [inclusive, setInclusive] = useState(false);
  const [paid, setPaid] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<BillPreview | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!cartReady(cart)) {
      const reset = setTimeout(() => setPreview(null), 0);
      return () => clearTimeout(reset);
    }
    const timer = setTimeout(() => {
      previewBill({
        billDate: today(),
        ...(partyId ? { partyId } : {}),
        priceInclusive: inclusive,
        lines: toBillLines(cart),
      })
        .then(setPreview)
        .catch((e: unknown) => {
          setPreview(null);
          showToast(
            e instanceof Error ? e.message : t("retail.failed"),
            "error",
          );
        });
    }, PREVIEW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [cart, partyId, inclusive, showToast, t]);

  const total = preview ? BigInt(preview.totalMinor) : 0n;
  const received = Object.values(paid).reduce(
    (s, v) => s + BigInt(v || "0"),
    0n,
  );
  const balance = total - received;

  async function post() {
    if (!preview) return;
    setSaving(true);
    try {
      const body = {
        billDate: today(),
        priceInclusive: inclusive,
        ...(warehouseId ? { warehouseId } : {}),
        ...(partyId ? { partyId } : {}),
        lines: toBillLines(cart),
        payments: Object.entries(paid)
          .filter(([, v]) => BigInt(v || "0") > 0n)
          .map(([modeId, amountMinor]) => ({ modeId, amountMinor })),
      };
      const bill = await createBill({ ...body, idempotencyKey: keyFor(body) });
      setCart([]);
      setPartyId("");
      setPaid({});
      setPreview(null);
      showToast(t("retail.counter.posted", { number: bill.number }), "success");
      onPosted(bill);
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("retail.failed"), "error");
    } finally {
      setSaving(false);
    }
  }

  return {
    cart,
    setCart,
    partyId,
    setPartyId,
    inclusive,
    setInclusive,
    paid,
    setPaid,
    preview,
    balance,
    saving,
    canPost:
      !!preview &&
      total > 0n &&
      balance >= 0n &&
      (balance === 0n || Boolean(partyId)) &&
      !saving,
    post,
  };
}
