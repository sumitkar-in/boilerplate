import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Card, MoneyDisplay, useAsyncData } from "@boilerplate/ui-common";
import { getGstOverview } from "../../api/gstOverview";

/** GST to pay in cash for the month of the range's last day; shown only where GST is set up. */
export function GstCard({ period }: { period: string }) {
  const { t } = useTranslation();
  const load = useCallback(
    () => getGstOverview(period, false).catch(() => null),
    [period],
  );
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  if (!data) return null;
  return (
    <Card title={t("accounting.dashboard.gst", { period })}>
      <Link to="../gst" className="text-lg font-semibold">
        <MoneyDisplay
          minorUnits={data.cashTotalMinor}
          currency={data.currency}
        />
      </Link>
    </Card>
  );
}
