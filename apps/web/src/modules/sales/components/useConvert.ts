import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData, useToast } from "@boilerplate/ui-common";
import { SALES_CONVERSIONS } from "@boilerplate/contracts";
import { itemRefs, listModes, warehouseRefs } from "../../retail";
import { convertDocument, type SalesDocument } from "../api";
import { today } from "../today";

export function useConvert(doc: SalesDocument, onDone: () => void) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("sales.failed");
  const targets = SALES_CONVERSIONS[doc.kind];
  const [to, setTo] = useState(targets[0]);
  const [date, setDate] = useState(today());
  const [warehouseId, setWarehouse] = useState("");
  const [supplierBillNo, setSupplierBillNo] = useState("");
  const [paid, setPaid] = useState<Record<string, string>>({});
  const [lots, setLots] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);
  const { data: warehouses } = useAsyncData(warehouseRefs, failed);
  const { data: modes } = useAsyncData(listModes, failed);
  const { data: items } = useAsyncData(itemRefs, failed);
  // Stock leaves only when a bill is made, so only then is a lot needed.
  const tracked = doc.lines
    .map((line, i) => ({ line, lineNo: i + 1 }))
    .filter(({ line }) => {
      const tracking = items?.find((x) => x.id === line.itemId)?.tracking;
      return to === "bill" && Boolean(tracking) && tracking !== "none";
    });

  async function convert() {
    setSaving(true);
    const payments = Object.entries(paid)
      .filter(([, amount]) => BigInt(amount || "0") > 0n)
      .map(([modeId, amountMinor]) => ({ modeId, amountMinor }));
    try {
      const made = await convertDocument(doc.id, {
        to,
        date,
        ...(warehouseId ? { warehouseId } : {}),
        ...(to === "bill" && payments.length ? { payments } : {}),
        ...(to === "purchase"
          ? { supplierBillNo: supplierBillNo.trim() }
          : {}),
        ...(tracked.length
          ? {
              lots: tracked
                .filter((x) => lots[x.lineNo])
                .map((x) => ({ lineNo: x.lineNo, lotId: lots[x.lineNo] })),
            }
          : {}),
      });
      showToast(t("sales.converted", { number: made.number }), "success");
      onDone();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    } finally {
      setSaving(false);
    }
  }

  return {
    targets,
    to,
    setTo,
    date,
    setDate,
    warehouseId,
    setWarehouse,
    warehouses: warehouses ?? [],
    supplierBillNo,
    setSupplierBillNo,
    modes: (modes ?? []).filter((m) => m.isActive),
    paid,
    setPaid,
    tracked,
    lots,
    setLots,
    canConvert: !saving && (to !== "purchase" || !!supplierBillNo.trim()),
    convert,
  };
}
