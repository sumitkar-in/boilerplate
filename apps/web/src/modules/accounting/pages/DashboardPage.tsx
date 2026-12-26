import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { AsyncBoundary, Input, useAsyncData } from "@boilerplate/ui-common";
import { getDashboard } from "../api/dashboard";
import { BranchSelect } from "../components/branches/BranchSelect";
import { FigureCards } from "../components/dashboard/FigureCards";
import { MonthlyChart } from "../components/dashboard/MonthlyChart";

const APRIL = 3;
/** The current April to March year so far. */
const yearStart = (today: Date) =>
  new Date(
    Date.UTC(
      today.getUTCFullYear() - (today.getUTCMonth() < APRIL ? 1 : 0),
      APRIL,
      1,
    ),
  );
const iso = (d: Date) => d.toISOString().slice(0, 10);

export function DashboardPage() {
  const { t } = useTranslation();
  const [from, setFrom] = useState(() => iso(yearStart(new Date())));
  const [to, setTo] = useState(() => iso(new Date()));
  const [branchId, setBranchId] = useState("");
  const load = useCallback(
    () => getDashboard({ from, to, branchId: branchId || undefined }),
    [from, to, branchId],
  );
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );
  return (
    <section
      className="flex flex-col gap-4"
      aria-label={t("accounting.dashboard.title")}
    >
      <div className="ui-form ui-form--inline">
        <Input
          type="date"
          label={t("accounting.dashboard.from")}
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
        <Input
          type="date"
          label={t("accounting.dashboard.to")}
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
        <BranchSelect value={branchId} onChange={setBranchId} />
      </div>
      <AsyncBoundary
        loading={loading}
        error={error}
        onRetry={() => void reload()}
        errorTitle={t("accounting.loadFailed")}
        retryLabel={t("accounting.documents.retry")}
      >
        {data && (
          <>
            <FigureCards data={data} />
            <MonthlyChart data={data} />
          </>
        )}
      </AsyncBoundary>
    </section>
  );
}
