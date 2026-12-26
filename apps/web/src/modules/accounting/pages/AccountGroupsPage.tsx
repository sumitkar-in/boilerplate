import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDown, ArrowUp, Edit2 } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  ErrorState,
  useAsyncData,
  useToast,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { getChartTree, orderGroups } from "../api";
import { useCanConfigure } from "../hooks";
import {
  ChartFormHost,
  type ChartForm,
} from "../components/chart/ChartFormHost";
import { groupRows, type GroupRow } from "../components/chart/groupRows";

/** Account groups in statement order. Moving one changes where it is listed and no figure. */
export function AccountGroupsPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const canConfigure = useCanConfigure();
  const [form, setForm] = useState<ChartForm | null>(null);
  const load = useCallback(() => getChartTree(), []);
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );

  async function move(row: GroupRow, by: -1 | 1) {
    const ids = [...row.siblings];
    const from = ids.indexOf(row.id);
    [ids[from], ids[from + by]] = [ids[from + by], ids[from]];
    try {
      await orderGroups(ids);
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.chart.saveFailed"),
        "error",
      );
    }
  }

  const plain = { sortable: false, filterable: false } as const;
  const debit = (row: GroupRow) =>
    row.nature === "asset" || row.nature === "expense";
  const statement = (row: GroupRow) =>
    row.nature === "income" || row.nature === "expense"
      ? "profitLoss"
      : "balanceSheet";
  const columns: AdvancedTableColumn<GroupRow>[] = [
    {
      key: "name",
      title: t("accounting.chart.groupName"),
      ...plain,
      getValue: (r) => r.name,
      render: (r) => (
        <span style={{ paddingInlineStart: `${r.depth}rem` }}>{r.name}</span>
      ),
    },
    {
      key: "nature",
      title: t("accounting.chart.nature"),
      ...plain,
      getValue: (r) => t(`accounting.nature.${r.nature}`),
    },
    {
      key: "balance",
      title: t("accounting.groups.normalBalance"),
      ...plain,
      getValue: (r) =>
        t(debit(r) ? "accounting.chart.debit" : "accounting.chart.credit"),
    },
    {
      key: "statement",
      title: t("accounting.groups.statement"),
      ...plain,
      getValue: (r) => t(`accounting.tabs.${statement(r) === "profitLoss" ? "profit-loss" : "balance-sheet"}`),
    },
    {
      key: "schedule",
      title: t("accounting.groups.schedule"),
      ...plain,
      getValue: (r) => r.schedule ?? "",
    },
    {
      key: "section",
      title: t("accounting.groups.section"),
      ...plain,
      getValue: (r) =>
        r.statementSection ? t(`accounting.sections.${r.statementSection}`) : "",
    },
    {
      key: "actions",
      title: "",
      ...plain,
      isAction: true,
      render: (r) =>
        canConfigure && (
          <span className="inline-flex gap-1">
            <Button
              size="sm"
              variant="ghost"
              disabled={r.siblings[0] === r.id}
              aria-label={`${t("accounting.groups.up")} ${r.name}`}
              onClick={() => void move(r, -1)}
            >
              <ArrowUp size={14} aria-hidden="true" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={r.siblings[r.siblings.length - 1] === r.id}
              aria-label={`${t("accounting.groups.down")} ${r.name}`}
              onClick={() => void move(r, 1)}
            >
              <ArrowDown size={14} aria-hidden="true" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label={`${t("accounting.chart.editGroup")} ${r.name}`}
              onClick={() => setForm({ kind: "group", id: r.id })}
            >
              <Edit2 size={14} aria-hidden="true" />
            </Button>
          </span>
        ),
    },
  ];

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.tabs.account-groups")}
    >
      <div className="ui-page-body">
        {error && <ErrorState title={error} onRetry={() => void reload()} />}
        {canConfigure && (
          <div className="flex justify-end px-4 py-2">
            <Button onClick={() => setForm({ kind: "group" })}>
              {t("accounting.chart.newGroup")}
            </Button>
          </div>
        )}
        <AdvancedDataTable<GroupRow>
          data={groupRows(data ?? [])}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          enableToolbar={false}
        />
      </div>
      {form && data && (
        <ChartFormHost
          form={form}
          tree={data}
          onClose={() => setForm(null)}
          onSaved={() => void reload()}
        />
      )}
    </section>
  );
}
