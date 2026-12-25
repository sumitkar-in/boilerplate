import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  MoneyDisplay,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import type { Answer } from "../../api/ai";

type Row = Record<string, string | number>;

export function AnswerTable({ answer }: { answer: Answer }) {
  const { t } = useTranslation();
  const { table, query } = answer;
  const columns = table.columns.map((c): AdvancedTableColumn<Row> => ({
    key: c.key,
    title: t(`retail.insights.answer.${c.key}`),
    sortable: false,
    filterable: false,
    getValue: (r) => String(r[c.key] ?? ""),
    render:
      c.type === "money"
        ? (r) => (
            <MoneyDisplay
              minorUnits={String(r[c.key] ?? "0")}
              currency={table.currency}
            />
          )
        : undefined,
  }));
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm opacity-70">
        {t(`retail.insights.kind.${query.kind}`)} · {query.from} – {query.to}
      </p>
      <AdvancedDataTable<Row>
        data={table.rows}
        rowKey={(r) => table.columns.map((c) => r[c.key]).join("|")}
        columns={columns}
        enableToolbar={false}
        emptyMessage={t("retail.insights.nothing")}
      />
    </div>
  );
}
