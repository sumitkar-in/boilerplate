import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Modal,
  MoneyDisplay,
  MoneyInput,
  Select,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { useIdempotentKey } from "../../../../core/hooks/useIdempotentKey";
import { listLedgers, listParties } from "../../api/documents";
import { settleFxBill, type FxBill } from "../../api/fx";
import { partyLedgerIds } from "./partyLedgerIds";

/** Payment of a foreign bill at the day's rate; the server books the exchange gain or loss. */
export function ForeignSettleDialog({
  bill,
  onClose,
  onDone,
}: {
  bill: FxBill;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const keyFor = useIdempotentKey("fx-pay");
  const load = useCallback(
    () => Promise.all([listLedgers(), listParties()]),
    [],
  );
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    rate: "",
    ledgerId: "",
    foreignMinor: bill.foreignOutstanding,
  });
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm({ ...form, [key]: e.target.value });

  async function submit() {
    setSaving(true);
    try {
      await settleFxBill(bill.billId, {
        ...form,
        idempotencyKey: keyFor({ ...form, billId: bill.billId }),
      });
      showToast(t("accounting.fx.paid"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.fx.failed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("accounting.fx.settleTitle", { billNo: bill.billNo })}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("accounting.receivables.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={
              saving ||
              !form.rate ||
              !form.ledgerId ||
              BigInt(form.foreignMinor || "0") <= 0n
            }
            onClick={() => void submit()}
          >
            {t("accounting.fx.settle")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm">
          {t("accounting.fx.outstanding")}{" "}
          <MoneyDisplay
            minorUnits={bill.foreignOutstanding}
            currency={bill.currency}
          />
        </p>
        <Input
          type="date"
          label={t("accounting.fx.date")}
          value={form.date}
          onChange={set("date")}
        />
        <Input
          label={t("accounting.fx.rate", { currency: bill.currency })}
          inputMode="decimal"
          value={form.rate}
          onChange={set("rate")}
        />
        <Select
          label={t("accounting.fx.bank")}
          value={form.ledgerId}
          options={[
            { value: "", label: t("accounting.fx.choose") },
            ...(data?.[0].rows ?? [])
              .filter(
                (l) =>
                  l.nature === "asset" &&
                  !l.isSystem &&
                  !partyLedgerIds(data?.[1].rows ?? []).has(l.id),
              )
              .map((l) => ({ value: l.id, label: `${l.code} ${l.name}` })),
          ]}
          onChange={set("ledgerId")}
        />
        <MoneyInput
          label={t("accounting.fx.amount")}
          currency={bill.currency}
          value={form.foreignMinor}
          onChange={(foreignMinor) => setForm({ ...form, foreignMinor })}
        />
      </div>
    </Modal>
  );
}
