import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";
import { useIdempotentKey } from "../../../../core/hooks/useIdempotentKey";
import {
  createBill,
  previewBill,
  type Bill,
  type BillPreview,
} from "../../api/retail";
import { useCustomerPrices } from "./useCustomerPrices";
import { cartReady, toBillLines, type CartLine } from "./cart";

/** What a bill carries besides its lines and payments. */
export type BillExtras = {
  billDiscountMinor: string;
  couponCode: string;
  seriesId: string;
  draftId: string;
  replacesBillId: string;
  shipToId: string;
  redeemPoints: string;
};
const NO_EXTRAS: BillExtras = {
  billDiscountMinor: "0",
  couponCode: "",
  seriesId: "",
  draftId: "",
  replacesBillId: "",
  shipToId: "",
  redeemPoints: "",
};

/** The optional fields, leaving out what was not filled in. */
const priced = (e: BillExtras) => ({
  ...(BigInt(e.billDiscountMinor || "0") > 0n
    ? { billDiscountMinor: e.billDiscountMinor }
    : {}),
  ...(e.couponCode.trim() ? { couponCode: e.couponCode.trim() } : {}),
  ...(Number(e.redeemPoints) > 0
    ? { redeemPoints: Math.floor(Number(e.redeemPoints)) }
    : {}),
});

/** Wait this long after the last change before asking the server for the totals. */
const PREVIEW_DELAY_MS = 300;
/** The shop's own calendar day: `toISOString` would give yesterday in the hours after midnight. */
const today = () => new Date().toLocaleDateString("en-CA");

/** The state of the counter: the cart, the live totals from the server, the payments, and posting the bill. */
export function useCounter(
  onPosted: (bill: Bill) => void,
  warehouseId?: string,
  branchId?: string,
) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const keyFor = useIdempotentKey("bill");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [partyId, setPartyId] = useState("");
  const [inclusive, setInclusive] = useState(false);
  const [paid, setPaid] = useState<Record<string, string>>({});
  const [references, setReferences] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<BillPreview | null>(null);
  const [saving, setSaving] = useState(false);
  const [extras, setExtras] = useState<BillExtras>(NO_EXTRAS);
  useCustomerPrices(cart, setCart, partyId, today());
  // An address and points belong to one customer: another customer starts without them.
  const changeParty = useCallback((id: string) => {
    setPartyId(id);
    setExtras((e) => ({ ...e, shipToId: "", redeemPoints: "" }));
  }, []);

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
        ...priced(extras),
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
  }, [cart, partyId, inclusive, extras, showToast, t]);

  const total = preview ? BigInt(preview.totalMinor) : 0n;
  const received = Object.values(paid).reduce(
    (s, v) => s + BigInt(v || "0"),
    0n,
  );
  const balance = total - received;

  /** Empties the counter for the next customer: nothing of the last one stays. */
  const reset = useCallback(() => {
    setCart([]);
    setPartyId("");
    setPaid({});
    setReferences({});
    setPreview(null);
    setExtras(NO_EXTRAS);
  }, []);

  async function post() {
    if (!preview) return;
    setSaving(true);
    try {
      const body = {
        billDate: today(),
        priceInclusive: inclusive,
        ...(warehouseId ? { warehouseId } : {}),
        ...(branchId ? { branchId } : {}),
        ...(partyId ? { partyId } : {}),
        ...priced(extras),
        ...(extras.shipToId ? { shipToId: extras.shipToId } : {}),
        ...(extras.seriesId ? { seriesId: extras.seriesId } : {}),
        ...(extras.draftId ? { draftId: extras.draftId } : {}),
        ...(extras.replacesBillId
          ? { replacesBillId: extras.replacesBillId }
          : {}),
        lines: toBillLines(cart),
        payments: Object.entries(paid)
          .filter(([, v]) => BigInt(v || "0") > 0n)
          .map(([modeId, amountMinor]) => ({
            modeId,
            amountMinor,
            ...(references[modeId] ? { reference: references[modeId] } : {}),
          })),
      };
      const bill = await createBill({ ...body, idempotencyKey: keyFor(body) });
      reset();
      showToast(t("retail.counter.posted", { number: bill.number }), "success");
      if (bill.warnings?.length)
        showToast(t("retail.counter.overLimit"), "error");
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
    setPartyId: changeParty,
    inclusive,
    setInclusive,
    paid,
    setPaid,
    references,
    setReferences,
    preview,
    balance,
    saving,
    extras,
    setExtras,
    reset,
    /** Everything on screen, ready to hold as a draft. */
    draftBody: () => ({
      billDate: today(),
      priceInclusive: inclusive,
      ...(partyId ? { partyId } : {}),
      ...(branchId ? { branchId } : {}),
      ...priced(extras),
      ...(extras.shipToId ? { shipToId: extras.shipToId } : {}),
      ...(extras.seriesId ? { seriesId: extras.seriesId } : {}),
      lines: toBillLines(cart),
    }),
    canPost:
      !!preview &&
      total > 0n &&
      balance >= 0n &&
      (balance === 0n || Boolean(partyId)) &&
      !saving,
    post,
  };
}
