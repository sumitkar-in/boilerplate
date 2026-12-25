import { useState } from "react";
import { Pause, Play, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, Input, useAsyncData, useToast } from "@boilerplate/ui-common";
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
  const [name, setName] = useState("");
  const fail = (e: unknown) =>
    showToast(e instanceof Error ? e.message : t("retail.failed"), "error");

  async function hold() {
    try {
      const body = {
        label: name.trim() || new Date().toLocaleTimeString(),
        replacesBillId: counter.extras.replacesBillId || undefined,
        bill: counter.draftBody(),
      };
      // A bill already held is saved over its earlier copy, so a failed save keeps that copy.
      const { draftId } = counter.extras;
      await (draftId ? saveDraft(draftId, body) : addDraft(body));
      counter.reset();
      setName("");
      showToast(t("retail.pos.billHeld"), "info");
      void reload();
    } catch (e) {
      fail(e);
    }
  }

  async function resume(draft: Draft) {
    // Resuming over a bill in progress would throw it away.
    if (counter.cart.length > 0)
      return showToast(t("retail.pos.holdFirst"), "error");
    try {
      const bill = draft.payload;
      const items = await itemRefs();
      counter.reset();
      counter.setCart(restoreCart(bill.lines, items));
      counter.setPartyId(bill.partyId ?? "");
      counter.setInclusive(Boolean(bill.priceInclusive));
      counter.setExtras((e) => ({
        ...e,
        billDiscountMinor: bill.billDiscountMinor ?? "0",
        couponCode: bill.couponCode ?? "",
        redeemPoints: bill.redeemPoints ? String(bill.redeemPoints) : "",
        draftId: draft.id,
        shipToId: bill.shipToId ?? "",
        seriesId: bill.seriesId ?? "",
        replacesBillId: draft.replacesBillId ?? "",
      }));
    } catch (e) {
      fail(e);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {counter.cart.length > 0 && (
        <Input
          label={t("retail.pos.holdName")}
          value={name}
          maxLength={100}
          onChange={(e) => setName(e.target.value)}
        />
      )}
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
