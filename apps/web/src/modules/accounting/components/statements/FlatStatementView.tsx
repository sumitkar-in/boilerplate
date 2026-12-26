import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Card, ErrorState, MoneyDisplay, StatusPill } from "@boilerplate/ui-common";
import { getStatement, type FlatStatement } from "../../api/layouts";
import { ExportButtons } from "../ExportButtons";
import { useReport } from "./useReport";

type Props = { path: string; resource: string; query: Record<string, string> };

/** A statement that the server lays out as rows: balance sheet by schedule line, cash flow by column. */
export function FlatStatementView({ path, resource, query }: Props) {
  const { t } = useTranslation();
  const key = JSON.stringify(query);
  const load = useCallback(
    () => getStatement(path, JSON.parse(key) as Record<string, string>),
    [path, key],
  );
  const { data, error, reload } = useReport(load);
  const label = (row: FlatStatement["rows"][number]) => {
    const fixed = row.key ? t(`accounting.rows.${row.key}`) : "";
    if (row.kind === "total") return t("accounting.rows.totalOf", { name: fixed });
    return [fixed, row.name].filter(Boolean).join(": ");
  };

  return (
    <>
      <ExportButtons resource={resource} query={query} />
      {error && <ErrorState title={error} onRetry={() => void reload()} />}
      {data && !data.balanced && (
        <div>
          <StatusPill label={t("accounting.reports.notBalanced")} tone="danger" />
        </div>
      )}
      {data && (
        <Card>
          <div className="overflow-x-auto">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>{t("accounting.reports.ledger")}</th>
                  {data.columns.map((c, i) => (
                    <th key={i}>{[c.from, c.to].filter(Boolean).join(" – ")}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row, i) => (
                  <tr key={i} className={row.kind === "total" ? "font-semibold" : undefined}>
                    {row.kind === "heading" ? (
                      <th colSpan={data.columns.length + 1}>{label(row)}</th>
                    ) : (
                      <td style={{ paddingInlineStart: row.kind === "total" ? undefined : "1.5rem" }}>
                        {label(row)}
                      </td>
                    )}
                    {row.amountsMinor?.map((v, n) => (
                      <td key={n}>
                        <MoneyDisplay minorUnits={v} currency={data.currency ?? undefined} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
