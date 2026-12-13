import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Unlock } from "lucide-react";
import {
  Button,
  EmptyState,
  Input,
  StatusPill,
  useToast,
} from "@boilerplate/ui-common";
import { isPending, unlockPeriodRange, type LockedRange } from "../api";

type Props = {
  ranges: LockedRange[];
  canConfigure: boolean;
  onChanged: () => void;
};

/** Every locked range, active first; an active one can be reopened with a reason. */
export function PeriodRangeList({ ranges, canConfigure, onChanged }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [openId, setOpenId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function confirm(id: string) {
    setBusy(true);
    try {
      const result = await unlockPeriodRange(id, reason);
      showToast(
        t(
          isPending(result)
            ? "accounting.periods.sentForApproval"
            : "accounting.periods.rangeUnlocked",
        ),
        "success",
      );
      setOpenId(null);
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

  if (ranges.length === 0) {
    return <EmptyState title={t("accounting.periods.rangeNone")} />;
  }
  const sorted = [...ranges].sort(
    (a, b) =>
      Number(!!a.unlockedAt) - Number(!!b.unlockedAt) ||
      b.fromDate.localeCompare(a.fromDate),
  );
  return (
    <ul className="flex flex-col gap-2">
      {sorted.map((r) => (
        <li
          key={r.id}
          className="flex flex-wrap items-center gap-3 rounded-md border border-[var(--border)] px-3 py-2"
        >
          <span className="font-medium">
            {r.fromDate} - {r.toDate}
          </span>
          <StatusPill
            label={
              r.unlockedAt
                ? t("accounting.periods.rangeReopened")
                : t("accounting.periods.rangeActive")
            }
            tone={r.unlockedAt ? "neutral" : "warning"}
          />
          <span className="text-xs text-[var(--text-muted)] grow">
            {r.unlockedAt ? (r.unlockReason ?? "") : r.reason}
          </span>
          {canConfigure && !r.unlockedAt && openId !== r.id && (
            <Button
              variant="ghost"
              icon={<Unlock className="w-3.5 h-3.5" aria-hidden="true" />}
              onClick={() => {
                setOpenId(r.id);
                setReason("");
              }}
            >
              {t("accounting.periods.rangeUnlock")}
            </Button>
          )}
          {openId === r.id && (
            <div className="flex items-end gap-2 w-full sm:w-auto">
              <Input
                label={t("accounting.periods.rangeUnlockReason")}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <Button
                disabled={busy || reason.trim().length < 3}
                onClick={() => void confirm(r.id)}
              >
                {t("accounting.periods.rangeUnlockConfirm")}
              </Button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
