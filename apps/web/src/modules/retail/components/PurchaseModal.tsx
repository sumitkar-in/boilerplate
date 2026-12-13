import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Modal,
  Select,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { useIdempotentKey } from "../../../core/hooks/useIdempotentKey";
import { vendorRefs } from "../api/refs";
import { createPurchase } from "../api/retail";
import { PurchaseLines } from "./PurchaseLines";
import { blankRow, type PurchaseRow } from "./purchaseRow";

const today = () => new Date().toISOString().slice(0, 10);

/** The supplier's bill: what was bought and at what cost. Goods arrive later, through a GRN. */
export function PurchaseModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("retail.failed");
  const keyFor = useIdempotentKey("purchase");
  const { data: vendors } = useAsyncData(vendorRefs, failed);
  const [partyId, setPartyId] = useState("");
  const [billNo, setBillNo] = useState("");
  const [date, setDate] = useState(today());
  const [rows, setRows] = useState<PurchaseRow[]>([blankRow()]);
  const [saving, setSaving] = useState(false);
  const pick = (
    label: string,
    list: Array<{ id: string; name: string }> | null,
  ) => [
    { value: "", label },
    ...(list ?? []).map((x) => ({ value: x.id, label: x.name })),
  ];
  const ready =
    !!partyId &&
    !!billNo.trim() &&
    rows.every((r) => r.itemId && Number(r.quantity) > 0);

  async function submit() {
    setSaving(true);
    try {
      const body = {
        partyId,
        supplierBillNo: billNo.trim(),
        purchaseDate: date,
        lines: rows.map((r) => ({
          itemId: r.itemId,
          quantity: r.quantity,
          unitCostMinor: r.unitCostMinor,
          taxCodeId: r.taxCodeId || undefined,
        })),
      };
      await createPurchase({ ...body, idempotencyKey: keyFor(body) });
      showToast(t("retail.purchases.created"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("retail.purchases.new")}
      maxWidth="60rem"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("retail.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={!ready || saving}
            onClick={() => void submit()}
          >
            {t("retail.save")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-3 gap-3">
        <Select
          label={t("retail.purchases.supplier")}
          value={partyId}
          options={pick(t("retail.choose"), vendors)}
          onChange={(e) => setPartyId(e.target.value)}
        />
        <Input
          label={t("retail.purchases.supplierBill")}
          value={billNo}
          onChange={(e) => setBillNo(e.target.value)}
        />
        <Input
          label={t("retail.date")}
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      <PurchaseLines rows={rows} onChange={setRows} />
    </Modal>
  );
}
