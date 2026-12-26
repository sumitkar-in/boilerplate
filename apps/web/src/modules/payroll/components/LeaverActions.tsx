import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PAYROLL_EXIT_REASONS } from "@boilerplate/contracts";
import { ApiError, Button, useToast } from "@boilerplate/ui-common";
import { lockLeaver, prepareSettlement, type Payee } from "../api/payroll";

/** Settling someone who is leaving, locking their attendance first when that is what stands in the way. */
export function LeaverActions({ payee }: { payee: Payee }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [reason, setReason] = useState("");
  const [needsLock, setNeedsLock] = useState(false);
  const { employeeId, leavingDate } = payee;

  const failed = (e: unknown) =>
    showToast(
      e instanceof Error ? e.message : t("payroll.loadFailed"),
      "error",
    );

  async function settle() {
    try {
      await prepareSettlement(employeeId, reason);
      showToast(t("payroll.pay.settlementReady"), "success");
    } catch (e) {
      if (e instanceof ApiError && e.code === "ATTENDANCE_NOT_LOCKED")
        setNeedsLock(true);
      failed(e);
    }
  }

  async function lockThenSettle(acceptAll: boolean) {
    try {
      await lockLeaver(employeeId, leavingDate!, acceptAll);
      setNeedsLock(false);
      await settle();
    } catch (e) {
      failed(e);
    }
  }

  return (
    <>
      <select
        aria-label={t("payroll.pay.exitReason")}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      >
        <option value="">{t("payroll.pay.exitReasons.other")}</option>
        {PAYROLL_EXIT_REASONS.map((r) => (
          <option key={r} value={r}>
            {t(`payroll.pay.exitReasons.${r}`)}
          </option>
        ))}
      </select>
      <Button size="sm" variant="ghost" onClick={() => void settle()}>
        {t("payroll.pay.settle")}
      </Button>
      {needsLock && (
        <>
          <Button size="sm" onClick={() => void lockThenSettle(false)}>
            {t("payroll.pay.lockAttendance")}
          </Button>
          <Button size="sm" onClick={() => void lockThenSettle(true)}>
            {t("payroll.pay.lockAnyway")}
          </Button>
        </>
      )}
    </>
  );
}
