import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";
import type { SalesDocumentKind } from "@boilerplate/contracts";
import {
  cartReady,
  itemRefs,
  restoreCart,
  toBillLines,
  type CartLine,
} from "../../retail";
import { createDocument, updateDocument, type SalesDocument } from "../api";
import { today } from "../today";

export function useDocumentForm(
  kind: SalesDocumentKind,
  current: SalesDocument | undefined,
  onSaved: () => void,
) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [cart, setCart] = useState<CartLine[]>([]);
  const [head, setHead] = useState({
    documentDate: current?.documentDate ?? today(),
    validUntil: current?.validUntil ?? "",
    partyId: current?.partyId ?? "",
    branchId: current?.branchId ?? "",
    priceInclusive: current?.priceInclusive ?? false,
    billDiscountMinor: current?.billDiscountMinor ?? "0",
    notes: current?.notes ?? "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!current) return;
    itemRefs()
      .then((items) => setCart(restoreCart(current.lines, items)))
      .catch(() => showToast(t("sales.failed"), "error"));
  }, [current, showToast, t]);

  async function save() {
    setSaving(true);
    const body = {
      documentDate: head.documentDate,
      priceInclusive: head.priceInclusive,
      billDiscountMinor: head.billDiscountMinor,
      ...(head.validUntil ? { validUntil: head.validUntil } : {}),
      ...(head.partyId ? { partyId: head.partyId } : {}),
      ...(head.branchId ? { branchId: head.branchId } : {}),
      ...(head.notes.trim() ? { notes: head.notes.trim() } : {}),
      lines: toBillLines(cart),
    };
    try {
      if (current) await updateDocument(current.id, body);
      else await createDocument({ ...body, kind });
      onSaved();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("sales.failed"), "error");
    } finally {
      setSaving(false);
    }
  }

  return {
    cart,
    setCart,
    head,
    set: (patch: Partial<typeof head>) => setHead((h) => ({ ...h, ...patch })),
    canSave: cartReady(cart) && !saving,
    save,
  };
}
