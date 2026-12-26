import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useToast } from "@boilerplate/ui-common";
import { Link } from "react-router-dom";
import { getFiscalYears, isPending, setPeriodLock } from "../../api";
import { useLoad } from "../../hooks";

/** The last day of the nth month of the year that starts on `start`. */
const monthEnd = (start: string, n: number) => {
  const [y, m] = start.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1 + n, 0)).toISOString().slice(0, 10);
};

/** Each fiscal year with buttons that lock the books through a month or quarter end. */
export function FiscalYearList({
  canConfigure,
  lockedThrough,
  onChanged,
}: {
  canConfigure: boolean;
  lockedThrough: string | null;
  onChanged: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const years = useLoad(getFiscalYears);
  const [busy, setBusy] = useState(false);

  async function lock(through: string) {
    setBusy(true);
    try {
      const result = await setPeriodLock(
        through,
        t("accounting.years.reason", { date: through }),
      );
      showToast(
        t(
          isPending(result)
            ? "accounting.periods.sentForApproval"
            : "accounting.periods.lockSaved",
        ),
        "success",
      );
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

  const button = (through: string, label: string) => (
    <Button
      key={through}
      size="sm"
      variant="outline"
      disabled={busy || (!!lockedThrough && through <= lockedThrough)}
      onClick={() => void lock(through)}
    >
      {label}
    </Button>
  );

  return (
    <ul className="flex flex-col gap-3 text-sm">
      {years.data?.map((y) => (
        <li key={y.end} className="flex flex-col gap-1">
          <span>
            {y.start} – {y.end} · {t(`accounting.years.status.${y.status}`)}
          </span>
          {canConfigure && y.status === "open" && (
            <span className="flex flex-wrap gap-1">
              {Array.from({ length: 12 }, (_, i) =>
                button(
                  monthEnd(y.start, i + 1),
                  new Date(monthEnd(y.start, i + 1)).toLocaleString(
                    i18n.language,
                    { month: "short", timeZone: "UTC" },
                  ),
                ),
              )}
              {[1, 2, 3, 4].map((q) => (
                <Button
                  key={`q${q}`}
                  size="sm"
                  variant="ghost"
                  disabled={
                    busy ||
                    (!!lockedThrough &&
                      monthEnd(y.start, q * 3) <= lockedThrough)
                  }
                  onClick={() => void lock(monthEnd(y.start, q * 3))}
                >
                  {t("accounting.years.quarter", { q })}
                </Button>
              ))}
            </span>
          )}
        </li>
      ))}
      <li>
        <Link to="../audit">{t("accounting.years.audit")}</Link>
      </li>
    </ul>
  );
}
