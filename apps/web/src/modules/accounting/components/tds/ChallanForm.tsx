import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Card,
  MoneyInput,
  Select,
  useAsyncData,
} from "@boilerplate/ui-common";
import { listLedgers } from "../../api/documents";
import { addChallan } from "../../api/withholdingReturns";
import { TextInput } from "./TextInput";
import { useRun } from "./useRun";

type Props = {
  kind: string;
  currency: string;
  voucherIds: string[];
  onDone: () => void;
};

export function ChallanForm({ kind, currency, voucherIds, onDone }: Props) {
  const { t } = useTranslation();
  const run = useRun();
  const [form, setForm] = useState({
    challanNo: "",
    bankCode: "",
    paidOn: new Date().toISOString().slice(0, 10),
    paidFromLedgerId: "",
    chargesLedgerId: "",
    interestMinor: "",
    lateFeeMinor: "",
  });
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));
  const load = useCallback(async () => (await listLedgers()).rows, []);
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  const extra = [form.interestMinor, form.lateFeeMinor].some(
    (v) => v && v !== "0",
  );
  const ledger = (
    label: string,
    key: "paidFromLedgerId" | "chargesLedgerId",
    nature: string,
  ) => (
    <Select
      label={label}
      value={form[key]}
      options={[
        { value: "", label: t("accounting.documents.selectLedger") },
        ...(data ?? [])
          .filter((l) => l.nature === nature)
          .map((l) => ({ value: l.id, label: `${l.code} ${l.name}` })),
      ]}
      onChange={(e) => set(key)(e.target.value)}
    />
  );
  const ready =
    voucherIds.length > 0 &&
    form.challanNo.trim() &&
    form.paidFromLedgerId &&
    (!extra || form.chargesLedgerId);

  async function save() {
    const ok = await run(() =>
      addChallan({
        kind,
        voucherIds,
        challanNo: form.challanNo.trim(),
        bankCode: form.bankCode.trim() || undefined,
        paidOn: form.paidOn,
        paidFromLedgerId: form.paidFromLedgerId,
        interestMinor: form.interestMinor || undefined,
        lateFeeMinor: form.lateFeeMinor || undefined,
        chargesLedgerId: extra ? form.chargesLedgerId : undefined,
      }),
    );
    if (ok) onDone();
  }

  return (
    <Card title={t("accounting.tdsReturns.challan")}>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <TextInput
          label={t("accounting.tdsReturns.challanNo")}
          value={form.challanNo}
          maxLength={32}
          onChange={set("challanNo")}
        />
        <TextInput
          label={t("accounting.tdsReturns.bankCode")}
          value={form.bankCode}
          maxLength={16}
          onChange={set("bankCode")}
        />
        <TextInput
          label={t("accounting.tdsReturns.paidOn")}
          type="date"
          value={form.paidOn}
          onChange={set("paidOn")}
        />
        {ledger(
          t("accounting.gstOverview.paidFrom"),
          "paidFromLedgerId",
          "asset",
        )}
        <MoneyInput
          label={t("accounting.gstOverview.interest")}
          currency={currency}
          value={form.interestMinor}
          onChange={set("interestMinor")}
        />
        <MoneyInput
          label={t("accounting.gstOverview.lateFee")}
          currency={currency}
          value={form.lateFeeMinor}
          onChange={set("lateFeeMinor")}
        />
        {extra &&
          ledger(
            t("accounting.gstOverview.charges"),
            "chargesLedgerId",
            "expense",
          )}
        <Button variant="primary" disabled={!ready} onClick={() => void save()}>
          {t("accounting.tdsReturns.payChallan", { count: voucherIds.length })}
        </Button>
      </div>
    </Card>
  );
}
