import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Lock } from "lucide-react";
import { Button, Input, useToast } from "@boilerplate/ui-common";
import { isPending, lockPeriodRange } from "../api";

type Props = { onChanged: () => void };

/** Locks every date from one date to another. */
export function PeriodRangeForm({ onChanged }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const invalid = !from || !to || from > to;

  async function submit() {
    setBusy(true);
    try {
      const result = await lockPeriodRange(from, to, reason);
      showToast(
        t(
          isPending(result)
            ? "accounting.periods.sentForApproval"
            : "accounting.periods.rangeLocked",
        ),
        "success",
      );
      setFrom("");
      setTo("");
      setReason("");
      onChanged();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 pt-1">
      <p className="text-xs text-[var(--text-muted)]">
        {t("accounting.periods.rangesHint")}
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Input
          type="date"
          label={t("accounting.periods.rangeFrom")}
          value={from}
          max={to || today}
          onChange={(e) => setFrom(e.target.value)}
        />
        <Input
          type="date"
          label={t("accounting.periods.rangeTo")}
          value={to}
          min={from || undefined}
          max={today}
          onChange={(e) => setTo(e.target.value)}
        />
        <Input
          label={t("accounting.periods.reason")}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
      {from && to && from > to && (
        <p className="text-xs text-[var(--danger)]">
          {t("accounting.periods.rangeInvalid")}
        </p>
      )}
      <div>
        <Button
          disabled={busy || invalid}
          icon={<Lock className="w-3.5 h-3.5" aria-hidden="true" />}
          onClick={() => void submit()}
        >
          {t("accounting.periods.rangeLock")}
        </Button>
      </div>
    </div>
  );
}
