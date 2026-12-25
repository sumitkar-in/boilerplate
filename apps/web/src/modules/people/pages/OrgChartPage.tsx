import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { getOrgChart } from "../api/organisation";

const INDENT_REM = 1.5;

/** Reporting lines of the people employed today, managers above their reports. */
export function OrgChartPage() {
  const { t } = useTranslation();
  const load = useCallback(() => getOrgChart(), []);
  const { data } = useAsyncData(load, t("people.loadFailed"));
  if (!data) return null;
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("people.org.chart")}
    >
      <div className="ui-page-body">
        {data.length === 0 && <p>{t("people.org.empty")}</p>}
        <ul role="tree">
          {data.map((r) => (
            <li
              key={r.id}
              role="treeitem"
              aria-level={r.depth + 1}
              style={{ paddingLeft: `${r.depth * INDENT_REM}rem` }}
              className="py-1"
            >
              <strong>{r.name}</strong>
              {r.designation ? ` · ${r.designation}` : ""}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
