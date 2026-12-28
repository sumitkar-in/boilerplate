import { SectionedProfitLoss } from "../components/statements/SectionedProfitLoss";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  buildQueryString,
  Card,
  ErrorState,
  Select,
} from "@boilerplate/ui-common";
import { PdfButton } from "../../../core/components/PdfButton";
import type { Range } from "../api";
import { getProfitLoss, getProfitLossByCostCentre } from "../api/statements";
import { useCostCentres } from "../components/costCentres/useCostCentres";
import { useUrlRange } from "../components/useUrlRange";
import { RangeBar } from "../components/RangeBar";
import { ByCostCentreTable } from "../components/statements/ByCostCentreTable";
import { ledgerLink } from "../components/statements/ledgerLink";
import { SectionRows, TotalRow } from "../components/statements/SectionRows";
import { ExportButtons } from "../components/ExportButtons";
import { useReport } from "../components/statements/useReport";

/** Value of the cost centre filter that shows one column per cost centre. */
const SPLIT = "split";

/** Income, expense and profit over a period, by group; optionally for one cost centre or split by all. */
export function ProfitLossPage() {
  const { t } = useTranslation();
  const fromUrl = useUrlRange();
  const [range, setRange] = useState<Range>(fromUrl);
  const [centre, setCentre] = useState("");
  const [applied, setApplied] = useState("");
  const { options } = useCostCentres();
  const split = applied === SPLIT;
  const [bySection, setBySection] = useState(false);

  const load = useCallback(
    async () =>
      split
        ? { split: await getProfitLossByCostCentre(range), tree: null }
        : {
            tree: await getProfitLoss({
              ...range,
              ...(applied && { costCentreId: applied }),
            }),
            split: null,
          },
    [range, applied, split],
  );
  const { data, error, reload } = useReport(load);
  const tree = data?.tree;
  const currency = tree?.currency ?? undefined;
  const linkTo = (id: string) =>
    ledgerLink(id, { ...range, costCentreId: applied });

  return (
    <section
      className="flex flex-col gap-4"
      aria-label={t("accounting.statements.profitLoss")}
    >
      <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <RangeBar
          onApply={(r) => {
            setRange(r);
            setApplied(centre);
          }}
        >
          {options.length > 0 && (
            <Select
              label={t("accounting.costCentres.one")}
              value={centre}
              options={[
                { value: "", label: t("accounting.statements.allCentres") },
                {
                  value: SPLIT,
                  label: t("accounting.statements.splitCentres"),
                },
                ...options,
              ]}
              onChange={(e) => setCentre(e.target.value)}
            />
          )}
        </RangeBar>
      </div>
      {!split && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={bySection}
            onChange={(e) => setBySection(e.target.checked)}
          />
          {t("accounting.columns.bySection")}
        </label>
      )}
      {bySection && !split && (
        <SectionedProfitLoss range={range} costCentreId={applied} />
      )}
      {!split && !bySection && (
        <div className="flex justify-end gap-2">
          <ExportButtons
            resource="profit-loss"
            query={{ ...range, costCentreId: applied }}
            formats={["csv", "xlsx"]}
          />
          <PdfButton
            path={`/accounting/reports/profit-loss/pdf${buildQueryString({
              ...range,
              costCentreId: applied,
            })}`}
          />
        </div>
      )}
      {error && <ErrorState title={error} onRetry={() => void reload()} />}
      {data?.split && (
        <Card>
          <ByCostCentreTable report={data.split} />
        </Card>
      )}
      {tree && !bySection && (
        <Card>
          <div className="overflow-x-auto">
            <table className="ui-table">
              <tbody>
                <SectionRows
                  title={t("accounting.statements.income")}
                  section={tree.income}
                  currency={currency}
                  linkTo={linkTo}
                />
                <SectionRows
                  title={t("accounting.statements.expense")}
                  section={tree.expense}
                  currency={currency}
                  linkTo={linkTo}
                />
              </tbody>
              <tfoot>
                <TotalRow
                  label={t("accounting.statements.profit")}
                  minor={tree.profitMinor}
                  currency={currency}
                />
              </tfoot>
            </table>
          </div>
        </Card>
      )}
    </section>
  );
}
