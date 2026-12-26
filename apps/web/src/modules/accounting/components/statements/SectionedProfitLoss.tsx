import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, ErrorState, Select } from "@boilerplate/ui-common";
import type { Range } from "../../api";
import { getSectionedProfitLoss } from "../../api/sections";
import { ExportButtons } from "../ExportButtons";
import { ledgerLink } from "./ledgerLink";
import { SectionedTable } from "./SectionedTable";
import { useReport } from "./useReport";

/** Revenue to net profit, with a column a period and the year before when asked. */
export function SectionedProfitLoss({ range, costCentreId }: { range: Range; costCentreId: string }) {
  const { t } = useTranslation();
  const [interval, setColumns] = useState("");
  const [compare, setCompare] = useState("");
  // Columns and comparison need both ends of the range.
  const bounded = Boolean(range.from && range.to);
  const query = Object.fromEntries(
    Object.entries({
      ...range,
      costCentreId,
      interval: bounded ? interval : "",
      compare: bounded ? compare : "",
    }).filter(([, v]) => v),
  ) as Record<string, string>;
  const key = JSON.stringify(query);
  const load = useCallback(() => getSectionedProfitLoss(JSON.parse(key) as Record<string, string>), [key]);
  const { data, error, reload } = useReport(load);
  const choose = (name: string, values: string[]) => [
    { value: "", label: t(`accounting.columns.${name}None`) },
    ...values.map((v) => ({ value: v, label: t(`accounting.columns.${v}`) })),
  ];

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <Select
          label={t("accounting.columns.label")}
          value={interval}
          disabled={!bounded}
          options={choose("interval", ["month", "quarter", "year"])}
          onChange={(e) => setColumns(e.target.value)}
        />
        <Select
          label={t("accounting.columns.compare")}
          value={compare}
          disabled={!bounded}
          options={choose("compare", ["previous-year"])}
          onChange={(e) => setCompare(e.target.value)}
        />
        <ExportButtons resource="profit-loss-sections" query={query} />
      </div>
      {!bounded && <p className="text-sm">{t("accounting.columns.needRange")}</p>}
      {error && <ErrorState title={error} onRetry={() => void reload()} />}
      {data && (
        <Card>
          <SectionedTable
            report={data}
            linkTo={(id) => ledgerLink(id, { ...range, costCentreId })}
          />
        </Card>
      )}
    </>
  );
}
