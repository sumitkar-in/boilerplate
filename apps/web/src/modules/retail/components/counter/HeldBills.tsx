import { Pause, Play, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import {
  addDraft,
  listDrafts,
  removeDraft,
  saveDraft,
  type Draft,
} from "../../api/billing";
import { itemRefs } from "../../api/refs";
import { restoreCart } from "./restore";
import type { useCounter } from "./useCounter";

/** Bills set aside for later, kept on the server so any counter can pick them up. */
export function HeldBills({
  counter,
}: {
  counter: ReturnType<typeof useCounter>;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { data: drafts, reload } = useAsyncData(listDrafts, t("retail.failed"));
  const fail = (e: unknown) =>
    showToast(e instanceof Error ? e.message : t("retail.failed"), "error");

  function clear() {
    counter.setCart([]);
    counter.setPartyId("");
    counter.setPaid({});
    counter.setExtras((e) => ({
      ...e,
      billDiscountMinor: "0",
      couponCode: "",
      draftId: "",
      replacesBillId: "",
    }));
  }

  async function hold() {
    try {
      const body = {
        label: new Date().toLocaleTimeString(),
        replacesBillId: counter.extras.replacesBillId || undefined,
        bill: counter.draftBody(),
      };
      // A bill already held is saved over its earlier copy, so a failed save keeps that copy.
      const { draftId } = counter.extras;
      await (draftId ? saveDraft(draftId, body) : addDraft(body));
      clear();
      showToast(t("retail.pos.billHeld"), "info");
      void reload();
    } catch (e) {
      fail(e);
    }
  }

  async function resume(draft: Draft) {
    try {
      const bill = draft.payload;
      counter.setCart(restoreCart(bill.lines, await itemRefs()));
      counter.setPartyId(bill.partyId ?? "");
      counter.setInclusive(Boolean(bill.priceInclusive));
      counter.setExtras((e) => ({
        ...e,
        billDiscountMinor: bill.billDiscountMinor ?? "0",
        couponCode: bill.couponCode ?? "",
        redeemPoints: bill.redeemPoints ? String(bill.redeemPoints) : "",
        draftId: draft.id,
        replacesBillId: draft.replacesBillId ?? "",
      }));
    } catch (e) {
      fail(e);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        size="sm"
        variant="outline"
        disabled={counter.cart.length === 0}
        onClick={() => void hold()}
      >
        <Pause size={14} aria-hidden="true" />
        {t("retail.pos.holdBill")}
      </Button>
      {(drafts ?? []).map((d) => (
        <div key={d.id} className="flex items-center gap-1">
          <Button size="sm" variant="secondary" onClick={() => void resume(d)}>
            <Play size={12} aria-hidden="true" />
            {d.label} ({d.payload.lines.length})
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={t("retail.billing.discard")}
            onClick={() => void removeDraft(d.id).then(reload).catch(fail)}
          >
            <Trash2 size={12} aria-hidden="true" />
          </Button>
        </div>
      ))}
    </div>
  );
}
