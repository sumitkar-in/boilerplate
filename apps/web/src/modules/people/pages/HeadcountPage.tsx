import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { getHeadcount, HEADCOUNT_GROUPS } from "../api/organisation";
import { CountTable } from "../components/CountTable";
import { useCountLabel } from "../components/useCountLabel";

/** Today's headcount by each dimension, and the total at each month end. */
export function HeadcountPage() {
  const { t } = useTranslation();
  const load = useCallback(() => getHeadcount(), []);
  const { data } = useAsyncData(load, t("people.loadFailed"));
  const label = useCountLabel();
  if (!data) return null;
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("people.org.headcount")}
    >
      <div className="ui-page-body">
        <h2>{t("people.org.total", { count: data.total })}</h2>
        <CountTable
          title={t("people.org.byMonth")}
          rows={data.monthly.map((m) => ({
            key: m.month,
            label: m.month,
            count: m.count,
          }))}
        />
        <div className="grid max-md:grid-cols-1 gap-4 md:grid-cols-2">
          {HEADCOUNT_GROUPS.filter((g) => data[g].some((c) => c.id !== "")).map(
            (group) => (
              <CountTable
                key={group}
                title={t(`people.org.groups.${group}`)}
                rows={data[group].map((c) => ({
                  key: c.id,
                  label: label(group, c.id),
                  count: c.count,
                }))}
              />
            ),
          )}
        </div>
      </div>
    </section>
  );
}
