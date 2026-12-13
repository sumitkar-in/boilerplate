import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PeriodLockFormCard, useToast } from "@boilerplate/ui-common";
import { isPending, setPeriodLock } from "../api";

type Props = {
  lockedThrough: string | null;
  canConfigure: boolean;
  onChanged: () => void;
};

/** Locks the books through a date, or reopens them with a written reason. */
export function PeriodLockCard({
  lockedThrough,
  canConfigure,
  onChanged,
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  async function apply(next: string | null, reason: string) {
    setBusy(true);
    try {
      const result = await setPeriodLock(next, reason);
      showToast(
        t(
          isPending(result)
            ? "accounting.periods.sentForApproval"
            : "accounting.periods.lockSaved",
        ),
        "success",
      );
      onChanged();
      return true;
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <PeriodLockFormCard
      lockedThrough={lockedThrough}
      canConfigure={canConfigure}
      busy={busy}
      title={t("accounting.periods.lockTitle")}
      lockedLabel={
        lockedThrough
          ? t("accounting.periods.lockedThrough", { date: lockedThrough })
          : undefined
      }
      notLockedLabel={t("accounting.periods.notLocked")}
      lockDateLabel={t("accounting.periods.lockDate")}
      reasonLabel={t("accounting.periods.reason")}
      reasonHint={t("accounting.periods.reasonHint")}
      lockLabel={t("accounting.periods.lock")}
      unlockLabel={t("accounting.periods.unlock")}
      onApply={apply}
    />
  );
}
