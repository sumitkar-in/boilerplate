import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { AdvancedDataTable, useAsyncData } from "@boilerplate/ui-common";
import { listRules, type HrRule } from "../api/people";

/** The dated rule data behind identifier formats and statutory thresholds. Presets are planning defaults. */
export function RulesPage() {
  const { t } = useTranslation();
  const { data, loading } = useAsyncData(listRules, t("people.loadFailed"));
  const columns = useMemo(() => {
    const text = (key: string, title: string, v: (r: HrRule) => string) => ({
      key,
      title,
      filterable: false,
      sortable: false,
      getValue: v,
    });
    return [
      text("kind", t("people.rules.kind"), (r) =>
        t(`people.rules.kinds.${r.kind}`),
      ),
      text("key", t("people.rules.key"), (r) => r.key),
      text("from", t("people.rules.effectiveFrom"), (r) => r.effectiveFrom),
      text("verified", t("people.rules.verified"), (r) =>
        r.verified ? t("people.rules.yes") : t("people.rules.planning"),
      ),
    ];
  }, [t]);
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("people.rules.title")}
    >
      <div className="ui-page-body">
        <AdvancedDataTable<HrRule>
          data={data ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t("people.rules.empty")}
        />
      </div>
    </section>
  );
}
