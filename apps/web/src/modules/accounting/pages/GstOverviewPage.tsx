import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  AsyncBoundary,
  Checkbox,
  MoneyDisplay,
  useAccess,
  useAsyncData,
} from "@boilerplate/ui-common";
import { getGstOverview } from "../api/gstOverview";
import { FilingCard } from "../components/gst/FilingCard";
import { SettleForm } from "../components/gst/SettleForm";

const HEADS = ["igst", "cgst", "sgst", "cess"] as const;
const ROWS = [
  "liability",
  "reverseCharge",
  "credit",
  "held",
  "cash",
  "carried",
] as const;
const lastMonth = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
    .toISOString()
    .slice(0, 7);
};

export function GstOverviewPage() {
  const { t } = useTranslation();
  const { canWrite, canConfigure } = useAccess();
  const [period, setPeriod] = useState(lastMonth);
  const [matchedOnly, setMatchedOnly] = useState(false);
  const load = useCallback(
    () => getGstOverview(period, matchedOnly),
    [period, matchedOnly],
  );
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );
  const money = (minor: string) => (
    <MoneyDisplay minorUnits={minor} currency={data!.currency} />
  );

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.gstOverview.title")}
    >
      <div className="flex flex-col gap-4 p-4 text-sm">
        <p>{t("accounting.gstOverview.hint")}</p>
        <label>
          {t("accounting.gstr2b.period")}
          <input
            type="month"
            className="ui-input"
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value || lastMonth());
              setMatchedOnly(false);
            }}
          />
        </label>
        <nav className="flex flex-wrap gap-3">
          <Link to="../gst-returns">{t("accounting.tabs.gst-returns")}</Link>
          <Link to="../gstr-2b">{t("accounting.tabs.gstr-2b")}</Link>
          <Link to="../itc">{t("accounting.tabs.itc")}</Link>
        </nav>
        <AsyncBoundary
          loading={loading}
          error={error}
          onRetry={() => void reload()}
          errorTitle={t("accounting.loadFailed")}
          retryLabel={t("accounting.documents.retry")}
        >
          {data && (
            <>
              <div className="overflow-x-auto">
                <table className="ui-table w-full">
                  <thead>
                    <tr>
                      <th>{data.gstin}</th>
                      {HEADS.map((h) => (
                        <th key={h}>{h.toUpperCase()}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {ROWS.filter((row) => data[row]).map((row) => (
                      <tr key={row}>
                        <th>{t(`accounting.gstOverview.rows.${row}`)}</th>
                        {HEADS.map((h) => (
                          <td key={h} className="text-right">
                            {money(data[row]![h])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {data.held && (
                <Checkbox
                  label={t("accounting.gstOverview.matchedOnly")}
                  checked={matchedOnly}
                  onChange={(e) => setMatchedOnly(e.target.checked)}
                />
              )}
              <p>
                {t("accounting.gstOverview.cashTotal")}{" "}
                {money(data.cashTotalMinor)}
                {data.settled && ` · ${t("accounting.gstOverview.settled")}`}
              </p>
              {canWrite && !data.settled && (
                <SettleForm
                  overview={data}
                  matchedOnly={matchedOnly}
                  onDone={() => void reload()}
                />
              )}
              <FilingCard
                overview={data}
                canEdit={canConfigure}
                onDone={() => void reload()}
              />
            </>
          )}
        </AsyncBoundary>
      </div>
    </section>
  );
}
