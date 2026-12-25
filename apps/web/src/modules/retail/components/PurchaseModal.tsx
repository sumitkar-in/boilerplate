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
import { BranchSelect } from "../../accounting";
import { vendorRefs } from "../api/refs";
import { createPurchase, previewPurchase } from "../api/retail";
import { PurchaseLines } from "./PurchaseLines";
import { ScanBill } from "./ScanBill";
import { rowsReady, toPurchaseLines, type PurchaseRow } from "./purchaseRow";
import { TotalsSummary } from "./TotalsSummary";
import { useServerTotals } from "./useServerTotals";

const today = () => new Date().toISOString().slice(0, 10);
const price = (key: string) => previewPurchase(JSON.parse(key));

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
  const [branchId, setBranchId] = useState("");
  const [date, setDate] = useState(today());
  const [rows, setRows] = useState<PurchaseRow[]>([]);
  const [saving, setSaving] = useState(false);
  const pick = (
    label: string,
    list: Array<{ id: string; name: string }> | null,
  ) => [
    { value: "", label },
    ...(list ?? []).map((x) => ({ value: x.id, label: x.name })),
  ];
  const priced = !!partyId && rowsReady(rows);
  const totals = useServerTotals(
    priced
      ? JSON.stringify({
          partyId,
          purchaseDate: date,
          lines: toPurchaseLines(rows),
        })
      : null,
    price,
  );
  const ready = priced && !!billNo.trim();

  async function submit() {
    setSaving(true);
    try {
      const body = {
        partyId,
        supplierBillNo: billNo.trim(),
        purchaseDate: date,
        lines: toPurchaseLines(rows),
        ...(branchId ? { branchId } : {}),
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
      <ScanBill
        onFilled={(bill) => {
          const name = bill.supplier.toLowerCase();
          const vendor = vendors?.find(
            (v) => name && v.name.toLowerCase() === name,
          );
          if (vendor) setPartyId(vendor.id);
          if (bill.billNo) setBillNo(bill.billNo);
          if (bill.date) setDate(bill.date);
          setRows(bill.rows);
        }}
      />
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
        <BranchSelect value={branchId} onChange={setBranchId} />
      </div>
      <PurchaseLines rows={rows} onChange={setRows} />
      <TotalsSummary totals={totals} />
    </Modal>
  );
}
