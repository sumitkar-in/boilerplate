import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Card,
  MoneyInput,
  Select,
  useAsyncData,
  useToast,
  localDay,
} from "@boilerplate/ui-common";
import { listLedgers } from "../../api/documents";
import { settleGst, type GstOverview } from "../../api/gstOverview";

type Props = {
  overview: GstOverview;
  matchedOnly: boolean;
  onDone: () => void;
};

export function SettleForm({ overview, matchedOnly, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [date, setDate] = useState(() => localDay());
  const [bank, setBank] = useState("");
  const [interest, setInterest] = useState("");
  const [fee, setFee] = useState("");
  const [charges, setCharges] = useState("");
  const load = useCallback(async () => (await listLedgers()).rows, []);
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  const pick = (
    label: string,
    value: string,
    nature: string,
    set: (id: string) => void,
  ) => (
    <Select
      label={label}
      value={value}
      options={[
        { value: "", label: t("accounting.documents.selectLedger") },
        ...(data ?? [])
          .filter((l) => l.nature === nature)
          .map((l) => ({ value: l.id, label: `${l.code} ${l.name}` })),
      ]}
      onChange={(e) => set(e.target.value)}
    />
  );
  const extra = [interest, fee].some((v) => v && v !== "0");

  async function save() {
    try {
      const done = await settleGst({
        period: overview.period,
        date,
        paidFromLedgerId: bank,
        interestMinor: interest || undefined,
        lateFeeMinor: fee || undefined,
        chargesLedgerId: extra ? charges : undefined,
        matchedOnly: matchedOnly || undefined,
      });
      showToast(
        t(`accounting.itc.${done.posted ? "posted" : "waiting"}`),
        "success",
      );
      onDone();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.drafts.failed"),
        "error",
      );
    }
  }

  return (
    <Card title={t("accounting.gstOverview.settle")}>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label>
          {t("accounting.itc.date")}
          <input
            type="date"
            className="ui-input"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        {pick(t("accounting.gstOverview.paidFrom"), bank, "asset", setBank)}
        <MoneyInput
          label={t("accounting.gstOverview.interest")}
          currency={overview.currency}
          value={interest}
          onChange={setInterest}
        />
        <MoneyInput
          label={t("accounting.gstOverview.lateFee")}
          currency={overview.currency}
          value={fee}
          onChange={setFee}
        />
        {extra &&
          pick(
            t("accounting.gstOverview.charges"),
            charges,
            "expense",
            setCharges,
          )}
        <Button
          variant="primary"
          disabled={!bank || (extra && !charges)}
          onClick={() => void save()}
        >
          {t("accounting.gstOverview.settle")}
        </Button>
      </div>
    </Card>
  );
}
