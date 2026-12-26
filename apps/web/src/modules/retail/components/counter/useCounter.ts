import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatMinorUnits, useToast } from "@boilerplate/ui-common";
import { offlinePreview } from "../../offline/offlineTotal";
import { isDropped, queueSale, type BillBody } from "../../offline/outbox";
import { printProvisional } from "../../offline/provisional";
import { useOutbox } from "../../offline/useOutbox";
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
  salespersonId: string;
  redeemPoints: string;
  customFields: Record<string, string>;
};
const NO_EXTRAS: BillExtras = {
  billDiscountMinor: "0",
  couponCode: "",
  seriesId: "",
  draftId: "",
  replacesBillId: "",
  shipToId: "",
  salespersonId: "",
  redeemPoints: "",
  customFields: {},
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

/** The server's currency, remembered for totalling a sale while it cannot be reached. */
const CURRENCY_KEY = "retail.currency";

/** Nothing that needs the server to work out: no customer, coupon, points or held or replaced bill. */
const walkInOnly = (
  partyId: string,
  extras: {
    couponCode: string;
    redeemPoints: string;
    draftId?: string;
    replacesBillId?: string;
  },
) =>
  !partyId &&
  !extras.couponCode &&
  !extras.redeemPoints &&
  !extras.draftId &&
  !extras.replacesBillId;

/** The state of the counter: the cart, the live totals from the server, the payments, and posting the bill. */
export function useCounter(
  onPosted: (bill: Bill) => void,
  warehouseId?: string,
  branchId?: string,
) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const keyFor = useIdempotentKey("bill");
  const outbox = useOutbox();
  const [cart, setCart] = useState<CartLine[]>([]);
  const [partyId, setPartyId] = useState("");
  const [inclusive, setInclusive] = useState(false);
  const [paid, setPaid] = useState<Record<string, string>>({});
  const [references, setReferences] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<BillPreview | null>(null);
  const [saving, setSaving] = useState(false);
  const [extras, setExtras] = useState<BillExtras>(NO_EXTRAS);
  useCustomerPrices(cart, setCart, { partyId, branchId }, today());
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
        ...(branchId ? { branchId } : {}),
        priceInclusive: inclusive,
        ...priced(extras),
        lines: toBillLines(cart),
      })
        .then((found) => {
          localStorage.setItem(CURRENCY_KEY, found.currency);
          setPreview(found);
        })
        .catch((e: unknown) => {
          // Without a connection, a simple walk-in sale can still be totalled and taken.
          const local =
            isDropped(e) && walkInOnly(partyId, extras)
              ? offlinePreview(
                  cart,
                  inclusive,
                  extras.billDiscountMinor,
                  localStorage.getItem(CURRENCY_KEY) ?? "",
                )
              : null;
          setPreview(local);
          if (local) return;
          showToast(
            e instanceof Error ? e.message : t("retail.failed"),
            "error",
          );
        });
    }, PREVIEW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [branchId, cart, partyId, inclusive, extras, showToast, t]);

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

  /** Keeps the sale to send later, under the key the server may already have seen. */
  function keepForLater(body: BillBody) {
    if (!preview || !walkInOnly(partyId, extras)) return false;
    const local = offlinePreview(
      cart,
      inclusive,
      extras.billDiscountMinor,
      preview.currency,
    );
    const taken = body.payments.reduce((s, p) => s + BigInt(p.amountMinor), 0n);
    // Paid in full, at a total this screen can state without asking anyone.
    if (!local || taken !== BigInt(local.totalMinor)) return false;
    keyFor.done();
    queueSale(outbox.key, {
      body,
      currency: local.currency,
      totalMinor: local.totalMinor,
      soldAt: new Date().toISOString(),
    });
    const printed = printProvisional(
      t("retail.offline.provisional"),
      cart,
      `${local.currency} ${formatMinorUnits(local.totalMinor)}`,
    );
    reset();
    showToast(t("retail.offline.kept"), "success");
    if (!printed) showToast(t("retail.offline.noSlip"), "error");
    return true;
  }

  async function post() {
    if (!preview) return;
    setSaving(true);
    let sent: BillBody | undefined;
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
        ...(extras.salespersonId
          ? { salespersonId: extras.salespersonId }
          : {}),
        ...(Object.values(extras.customFields).some(Boolean)
          ? { customFields: extras.customFields }
          : {}),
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
      sent = { ...body, idempotencyKey: keyFor(body) };
      const bill = await createBill(sent);
      keyFor.done();
      reset();
      showToast(t("retail.counter.posted", { number: bill.number }), "success");
      if (bill.warnings?.length)
        showToast(t("retail.counter.overLimit"), "error");
      onPosted(bill);
    } catch (e) {
      if (sent && isDropped(e) && keepForLater(sent)) return;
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
