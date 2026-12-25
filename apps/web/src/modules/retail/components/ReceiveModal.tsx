import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import {
  Button,
  DateInput,
  Input,
  Modal,
  SearchableSelect,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import type { ItemTracking } from "../../../core/lots";
import { useIdempotentKey } from "../../../core/hooks/useIdempotentKey";
import { warehouseRefs } from "../api/refs";
import { ReceiveLotRows } from "./ReceiveLotRows";
import { getPurchase, receivePurchase, type GrnLotInput } from "../api/retail";

const today = () => new Date().toISOString().slice(0, 10);

/** Goods received note: what arrived against the purchase, per line, with optional lot breakdown. */
export function ReceiveModal({
  purchaseId,
  onClose,
  onDone,
}: {
  purchaseId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("retail.failed");
  const keyFor = useIdempotentKey("grn");
  const load = useCallback(() => getPurchase(purchaseId), [purchaseId]);
  const { data } = useAsyncData(load, failed);
  const { data: houses } = useAsyncData(warehouseRefs, failed);
  const [warehouseId, setWarehouseId] = useState("");
  const [date, setDate] = useState(today());
  const [got, setGot] = useState<Record<string, string>>({});
  const [lotsByLine, setLotsByLine] = useState<Record<string, GrnLotInput[]>>(
    {},
  );
  const [saving, setSaving] = useState(false);
  const left = (l: { quantity: string; receivedQuantity: string }) =>
    String(Math.max(Number(l.quantity) - Number(l.receivedQuantity), 0));

  const addLot = (lineId: string, defaultQty: string) => {
    setLotsByLine((cur) => ({
      ...cur,
      [lineId]: [
        ...(cur[lineId] ?? []),
        {
          lotNo: "",
          quantity: (cur[lineId] ?? []).length === 0 ? defaultQty : "1",
        },
      ],
    }));
  };

  /** Scanned serials or IMEIs, one unit each; blank rows give way to them. */
  const addUnits = (
    lineId: string,
    units: Array<{ lotNo: string; imei2: string }>,
  ) => {
    setLotsByLine((cur) => ({
      ...cur,
      [lineId]: [
        ...(cur[lineId] ?? []).filter((x) => x.lotNo.trim()),
        ...units.map((u) => ({ ...u, quantity: "1" })),
      ],
    }));
  };

  const editLot = (
    lineId: string,
    idx: number,
    patch: Partial<GrnLotInput>,
  ) => {
    setLotsByLine((cur) => ({
      ...cur,
      [lineId]: (cur[lineId] ?? []).map((lot, i) =>
        i === idx ? { ...lot, ...patch } : lot,
      ),
    }));
  };

  const removeLot = (lineId: string, idx: number) => {
    setLotsByLine((cur) => ({
      ...cur,
      [lineId]: (cur[lineId] ?? []).filter((_, i) => i !== idx),
    }));
  };

  async function submit() {
    if (!data) return;
    setSaving(true);
    try {
      const body = {
        warehouseId,
        receiptDate: date,
        lines: data.lines
          .map((l) => {
            const lineLots = (lotsByLine[l.id] ?? [])
              .filter((x) => x.lotNo.trim() && Number(x.quantity) > 0)
              .map((x) => ({
                lotNo: x.lotNo.trim(),
                ...(x.imei2?.trim() ? { imei2: x.imei2.trim() } : {}),
                quantity: x.quantity.trim(),
                ...(x.mfgDate ? { mfgDate: x.mfgDate } : {}),
                ...(x.expiryDate ? { expiryDate: x.expiryDate } : {}),
                ...(x.salePriceMinor && x.salePriceMinor !== "0"
                  ? { salePriceMinor: x.salePriceMinor }
                  : {}),
              }));
            return {
              purchaseLineId: l.id,
              quantity: (got[l.id] ?? left(l)).trim() || "0",
              ...(lineLots.length > 0 ? { lots: lineLots } : {}),
            };
          })
          .filter((l) => Number(l.quantity) > 0),
      };
      await receivePurchase(purchaseId, {
        ...body,
        idempotencyKey: keyFor(body),
      });
      showToast(t("retail.purchases.received"), "success");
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
      title={t("retail.purchases.receiveTitle", { number: data?.number ?? "" })}
      maxWidth="760px"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("retail.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={!warehouseId || saving || !data}
            onClick={() => void submit()}
          >
            {t("retail.purchases.receive")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 [&_.ui-field]:mb-0">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <SearchableSelect
            label={t("retail.warehouse")}
            value={warehouseId}
            options={[
              { value: "", label: t("retail.choose") },
              ...(houses ?? []).map((w) => ({ value: w.id, label: w.name })),
            ]}
            onValueChange={setWarehouseId}
          />
          <DateInput label={t("retail.date")} value={date} onChange={setDate} />
        </div>

        {(data?.lines ?? []).map((l) => {
          const lineQty = got[l.id] ?? left(l);
          const lineLots = lotsByLine[l.id] ?? [];
          return (
            <div
              key={l.id}
              className="flex flex-col gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-soft)] p-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-[2fr_1fr_auto] items-end gap-2">
                <div className="pb-1">
                  <div className="font-medium text-sm">{l.item}</div>
                  <div className="text-xs opacity-70">
                    {t("retail.purchases.ordered", {
                      qty: l.quantity,
                      got: l.receivedQuantity,
                    })}
                  </div>
                </div>
                <Input
                  label={t("retail.purchases.arrived")}
                  value={lineQty}
                  inputMode="decimal"
                  onChange={(e) => setGot({ ...got, [l.id]: e.target.value })}
                />
                <Button
                  variant="outline"
                  size="sm"
                  className="h-[36px]"
                  onClick={() => addLot(l.id, lineQty)}
                >
                  <Plus size={14} aria-hidden="true" />
                  {t("inventory.lots.lotNo")}
                </Button>
              </div>

              <ReceiveLotRows
                tracking={(l.tracking ?? "none") as ItemTracking}
                lots={lineLots}
                received={lineQty}
                currency={data?.currency ?? "INR"}
                onEdit={(idx, patch) => editLot(l.id, idx, patch)}
                onRemove={(idx) => removeLot(l.id, idx)}
                onScan={(units) => addUnits(l.id, units)}
              />
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
