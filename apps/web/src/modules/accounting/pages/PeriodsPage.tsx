import { useTranslation } from "react-i18next";
import { Card, EmptyState, StatusPill } from "@boilerplate/ui-common";
import { getPeriods } from "../api";
import { BaseCurrencyCard } from "../components/BaseCurrencyCard";
import { LockApprovalCard } from "../components/LockApprovalCard";
import { PeriodLockCard } from "../components/PeriodLockCard";
import { PeriodRangesCard } from "../components/PeriodRangesCard";
import { FiscalYearList } from "../components/yearclose/FiscalYearList";
import { YearCloseCard } from "../components/yearclose/YearCloseCard";
import { useCanConfigure, useLoad } from "../hooks";

/** Books settings: base currency, period lock and the lock history. */
export function PeriodsPage() {
  const { t } = useTranslation();
  const canConfigure = useCanConfigure();
  const periods = useLoad(getPeriods);
  const state = periods.data;
  if (!state) return null;

  return (
    <section
      className="flex flex-col gap-4"
      aria-label={t("accounting.periods.title")}
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <BaseCurrencyCard
          current={state.baseCurrency}
          canConfigure={canConfigure}
          onChanged={() => void periods.reload()}
        />
        <PeriodLockCard
          lockedThrough={state.lockedThrough}
          canConfigure={canConfigure}
          onChanged={() => void periods.reload()}
        />
      </div>

      <LockApprovalCard
        required={state.approvalRequired}
        requests={state.requests}
        canConfigure={canConfigure}
        onChanged={() => void periods.reload()}
      />

      <PeriodRangesCard
        ranges={state.ranges}
        canConfigure={canConfigure}
        onChanged={() => void periods.reload()}
      />

      <Card title={t("accounting.years.title")}>
        <FiscalYearList
          canConfigure={canConfigure}
          lockedThrough={state.lockedThrough}
          onChanged={() => void periods.reload()}
        />
      </Card>

      <YearCloseCard
        currency={state.baseCurrency}
        canConfigure={canConfigure}
      />

      <Card
        title={t("accounting.periods.history")}
        actions={
          <StatusPill
            label={String(state.history.length)}
            tone="neutral"
            dot={false}
          />
        }
      >
        {state.history.length === 0 ? (
          <EmptyState
            title={t("accounting.periods.noHistory", {
              defaultValue: "No period lock changes yet",
            })}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>{t("accounting.periods.when")}</th>
                  <th>{t("accounting.periods.from")}</th>
                  <th>{t("accounting.periods.to")}</th>
                  <th>{t("accounting.periods.reason")}</th>
                </tr>
              </thead>
              <tbody>
                {state.history.map((h) => (
                  <tr key={h.id}>
                    <td>{new Date(h.createdAt).toLocaleString()}</td>
                    <td>{h.previousLockedThrough ?? "-"}</td>
                    <td>{h.lockedThrough ?? t("accounting.periods.none")}</td>
                    <td>{h.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </section>
  );
}
