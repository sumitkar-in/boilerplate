import { formatMoney } from "@boilerplate/contracts";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Modal,
  MoneyDisplay,
  MoneyInput,
  Select,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  allocateBill,
  listSettlements,
  type Bill,
} from "../../api/receivables";

type Props = { bill: Bill; onClose: () => void; onDone: () => void };

const smaller = (a: bigint, b: bigint) => (a < b ? a : b);

/** Allocate part or all of one unapplied receipt or payment line to a bill. Admin-only on the server. */
export function AllocateDialog({ bill, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const load = useCallback(
    () =>
      listSettlements({
        partyId: bill.partyId,
        direction: bill.direction,
        limit: 100,
        offset: 0,
      }),
    [bill.partyId, bill.direction],
  );
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  const [pick, setPick] = useState("");
  const [amount, setAmount] = useState("0");
  const [saving, setSaving] = useState(false);
  const attempt = useRef<{ body: string; key: string } | null>(null);
  const rows = data?.rows ?? [];
  const chosen = rows.find((r) => `${r.voucherId}:${r.lineNo}` === pick);

  function choose(value: string) {
    setPick(value);
    const row = rows.find((r) => `${r.voucherId}:${r.lineNo}` === value);
    // Default to as much as fits: the smaller of what the bill owes and what the line has left.
    if (row)
      setAmount(
        smaller(
          BigInt(bill.outstandingMinor),
          BigInt(row.unappliedMinor),
        ).toString(),
      );
  }

  async function submit() {
    if (!chosen || BigInt(amount || "0") <= 0n) {
      showToast(t("accounting.bills.amountRequired"), "error");
      return;
    }
    const body = {
      settlementVoucherId: chosen.voucherId,
      settlementLineNo: chosen.lineNo,
      amountMinor: amount,
    };
    const probe = JSON.stringify(body);
    // A retry of the same request reuses its key, so a lost response never allocates twice.
    if (attempt.current?.body !== probe) {
      attempt.current = { body: probe, key: `alloc-${crypto.randomUUID()}` };
    }
    setSaving(true);
    try {
      await allocateBill(bill.id, {
        ...body,
        idempotencyKey: attempt.current.key,
      });
      showToast(t("accounting.bills.allocated"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.bills.allocateFailed"),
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
      title={t("accounting.bills.allocateTitle", { billNo: bill.billNo })}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("accounting.receivables.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={saving || !chosen}
            onClick={() => void submit()}
          >
            {t("accounting.bills.allocate")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm">
          {t("accounting.bills.outstanding")}{" "}
          <MoneyDisplay
            minorUnits={bill.outstandingMinor}
            currency={bill.currency}
          />
        </p>
        <Select
          label={t("accounting.bills.settlement")}
          value={pick}
          options={[
            { value: "", label: t("accounting.bills.chooseSettlement") },
            ...rows.map((r) => ({
              value: `${r.voucherId}:${r.lineNo}`,
              label: `${r.number} · ${r.voucherDate} · ${t("accounting.settlements.unapplied")} ${formatMoney(r.unappliedMinor, r.currency)}`,
            })),
          ]}
          onChange={(e) => choose(e.target.value)}
        />
        {data && rows.length === 0 && (
          <p className="text-xs opacity-75">
            {t("accounting.bills.noSettlements")}
          </p>
        )}
        <MoneyInput
          label={t("accounting.bills.amount")}
          currency={bill.currency}
          value={amount}
          onChange={setAmount}
        />
      </div>
    </Modal>
  );
}
