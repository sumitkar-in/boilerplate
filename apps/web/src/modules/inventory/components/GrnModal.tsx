import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Modal,
  useAsyncData,
  useToast,
  localDay,
} from "@boilerplate/ui-common";
import { getTransfer, receiveTransfer } from "../api/stock";
import { GrnLots } from "./GrnLots";
import { NONE, unitLine, type GrnUnits } from "./grnUnits";

const today = () => localDay();

/** Goods received note: what arrived in good order and what is short, per line. Defaults to all arrived. */
export function GrnModal({
  transferId,
  onClose,
  onDone,
}: {
  transferId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("inventory.loadFailed");
  const load = useCallback(() => getTransfer(transferId), [transferId]);
  const { data } = useAsyncData(load, failed);
  const [date, setDate] = useState(today());
  const [reason, setReason] = useState("");
  const [got, setGot] = useState<Record<string, string>>({});
  const [short, setShort] = useState<Record<string, string>>({});
  const [units, setUnits] = useState<Record<string, GrnUnits>>({});
  const [saving, setSaving] = useState(false);
  const attempt = useRef<{ body: string; key: string } | null>(null);

  async function submit() {
    if (!data) return;
    setSaving(true);
    try {
      const fields = {
        receiptDate: date,
        reason: reason.trim() || undefined,
        lines: data.lines
          .map((l) =>
            l.lots.length > 0
              ? unitLine(l.itemId, units[l.itemId])
              : {
                  itemId: l.itemId,
                  receivedQty: (got[l.itemId] ?? l.inTransitQty).trim() || "0",
                  shortQty: (short[l.itemId] ?? "").trim() || undefined,
                },
          )
          .filter((l) => Number(l.receivedQty) > 0 || Number(l.shortQty) > 0),
      };
      const body = JSON.stringify(fields);
      if (attempt.current?.body !== body)
        attempt.current = { body, key: `grn-${crypto.randomUUID()}` };
      await receiveTransfer(transferId, {
        ...fields,
        idempotencyKey: attempt.current.key,
      });
      showToast(t("inventory.transfers.received"), "success");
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
      title={t("inventory.transfers.grn", { number: data?.number ?? "" })}
      maxWidth="52rem"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("inventory.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={saving || !data}
            onClick={() => void submit()}
          >
            {t("inventory.transfers.receive")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Input
          label={t("inventory.transfers.receiptDate")}
          value={date}
          placeholder="YYYY-MM-DD"
          onChange={(e) => setDate(e.target.value)}
        />
        <Input
          label={t("inventory.transfers.reason")}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
      <div className="overflow-x-auto">
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-left">
              <th>{t("inventory.name")}</th>
              <th>{t("inventory.transfers.onTheWay")}</th>
              <th>{t("inventory.transfers.arrived")}</th>
              <th>{t("inventory.transfers.short")}</th>
            </tr>
          </thead>
          <tbody>
            {(data?.lines ?? [])
              .filter((l) => Number(l.inTransitQty) > 0)
              .map((l) => (
                <tr key={l.itemId}>
                  <td>
                    {l.sku} {l.item}
                  </td>
                  <td>
                    {l.inTransitQty} {l.unit}
                  </td>
                  {l.lots.length > 0 ? (
                    <td colSpan={2}>
                      <GrnLots
                        lots={l.lots}
                        value={units[l.itemId] ?? NONE}
                        onChange={(v) => setUnits({ ...units, [l.itemId]: v })}
                      />
                    </td>
                  ) : (
                    <>
                      <td>
                        <input
                          className="ui-input"
                          aria-label={`${t("inventory.transfers.arrived")} ${l.item}`}
                          inputMode="decimal"
                          value={got[l.itemId] ?? l.inTransitQty}
                          onChange={(e) =>
                            setGot({ ...got, [l.itemId]: e.target.value })
                          }
                        />
                      </td>
                      <td>
                        <input
                          className="ui-input"
                          aria-label={`${t("inventory.transfers.short")} ${l.item}`}
                          inputMode="decimal"
                          value={short[l.itemId] ?? ""}
                          onChange={(e) =>
                            setShort({ ...short, [l.itemId]: e.target.value })
                          }
                        />
                      </td>
                    </>
                  )}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
