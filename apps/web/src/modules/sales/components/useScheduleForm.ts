import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";
import type { SalesFrequency } from "@boilerplate/contracts";
import { cartReady, toBillLines, type CartLine } from "../../retail";
import { addSchedule } from "../api";
import { today } from "../today";

export function useScheduleForm(onSaved: () => void) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [cart, setCart] = useState<CartLine[]>([]);
  const [head, setHead] = useState({
    name: "",
    partyId: "",
    branchId: "",
    frequency: "monthly" as SalesFrequency,
    startDate: today(),
    endDate: "",
    priceInclusive: false,
  });
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    const { branchId, endDate, ...rest } = head;
    try {
      await addSchedule({
        ...rest,
        name: head.name.trim(),
        ...(branchId ? { branchId } : {}),
        ...(endDate ? { endDate } : {}),
        lines: toBillLines(cart),
      });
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
    canSave:
      cartReady(cart) && !!head.name.trim() && !!head.partyId && !saving,
    save,
  };
}
