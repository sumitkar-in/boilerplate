import { ScheduleSection } from "../components/statements/balanceSheet/ScheduleSection";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  buildQueryString,
  Button,
  Card,
  ErrorState,
  Input,
  StatusPill,
} from "@boilerplate/ui-common";
import { PdfButton } from "../../../core/components/PdfButton";
import { getBalanceSheet } from "../api/statements";
import { BranchFilterSelect } from "../components/branches/BranchFilterSelect";
import { ledgerLink } from "../components/statements/ledgerLink";
import { ComparativeTable } from "../components/statements/balanceSheet/ComparativeTable";
import { LayoutTables } from "../components/statements/balanceSheet/LayoutTables";
import { ViewPicker } from "../components/statements/balanceSheet/ViewPicker";
import {
  loadView,
  saveView,
  type BalanceSheetView,
} from "../components/statements/balanceSheet/views";
import { ExportButtons } from "../components/ExportButtons";
import { useReport } from "../components/statements/useReport";

/** Assets against liabilities and equity as of a date, with the profit to date inside equity. */
export function BalanceSheetPage() {
  const { t } = useTranslation();
  const [asOf, setAsOf] = useState("");
  const [branchId, setBranchId] = useState("");
  const [compareTo, setCompareTo] = useState("");
  const [view, setView] = useState<BalanceSheetView>(loadView);
  const [filters, setFilters] = useState<{
    asOf?: string;
    branchId?: string;
    compareTo?: string;
  }>({});
  const load = useCallback(
    () => getBalanceSheet({ asOf: filters.asOf, branchId: filters.branchId }),
    [filters],
  );
  const loadEarlier = useCallback(
    () =>
      filters.compareTo
        ? getBalanceSheet({
            asOf: filters.compareTo,
            branchId: filters.branchId,
          })
        : Promise.resolve(null),
    [filters],
  );
  const { data, error, reload } = useReport(load);
  const { data: earlier } = useReport(loadEarlier);
  const linkTo = (id: string) =>
    ledgerLink(id, { to: filters.asOf, branchId: filters.branchId });

  return (
    <section
      className="flex flex-col gap-4"
      aria-label={t("accounting.statements.balanceSheet")}
    >
      <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="ui-form ui-form--inline">
          <BranchFilterSelect value={branchId} onChange={setBranchId} />
          <ViewPicker
            value={view}
            onChange={(v) => {
              setView(v);
              saveView(v);
            }}
          />
          <Input
            type="date"
            label={t("accounting.statements.asOf")}
            value={asOf}
            onChange={(e) => setAsOf(e.target.value)}
          />
          {view === "comparative" && (
            <Input
              type="date"
              label={t("accounting.statements.compareTo")}
              value={compareTo}
              onChange={(e) => setCompareTo(e.target.value)}
            />
          )}
          <Button
            onClick={() =>
              setFilters({
                asOf: asOf || undefined,
                branchId: branchId || undefined,
                compareTo: compareTo || undefined,
              })
            }
          >
            {t("accounting.reports.apply")}
          </Button>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <ExportButtons
          resource="balance-sheet"
          query={{ asOf: filters.asOf, branchId: filters.branchId }}
          formats={["csv", "xlsx"]}
        />
        <PdfButton
          path={`/accounting/reports/balance-sheet/pdf${buildQueryString({
            asOf: filters.asOf,
            branchId: filters.branchId,
          })}`}
        />
      </div>
      <ScheduleSection filters={filters}>
      {error && <ErrorState title={error} onRetry={() => void reload()} />}
      {data && !data.balanced && (
        <div>
          <StatusPill
            label={t("accounting.reports.notBalanced")}
            tone="danger"
          />
        </div>
      )}
      {data && view === "comparative" && earlier && (
        <Card>
          <ComparativeTable current={data} earlier={earlier} linkTo={linkTo} />
        </Card>
      )}
      {data && view === "comparative" && !earlier && (
        <p className="text-sm">{t("accounting.statements.pickCompareDate")}</p>
      )}
      {data && view !== "comparative" && (
        <LayoutTables view={view} data={data} linkTo={linkTo} />
      )}
      </ScheduleSection>
    </section>
  );
}
