import { PdfButton } from "../../../core/components/PdfButton";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAccess, useAsyncData } from "@boilerplate/ui-common";
import { getBaseCurrency, getSummary, listRuns, runLines } from "../api/assets";
import { money } from "../components/money";
import { RunDepreciation } from "../components/RunDepreciation";

/** Run depreciation, see the register by category and read what each run booked. */
export function DepreciationPage() {
  const { t, i18n } = useTranslation();
  const { canConfigure } = useAccess();
  const failed = t("assets.loadFailed");
  const [tick, setTick] = useState(0);
  const summary = useAsyncData(
    useCallback(() => getSummary().then((r) => ({ r, tick })), [tick]),
    failed,
  );
  const runs = useAsyncData(
    useCallback(() => listRuns().then((r) => ({ r, tick })), [tick]),
    failed,
  );
  const [open, setOpen] = useState<string | null>(null);
  const lines = useAsyncData(
    useCallback(() => (open ? runLines(open) : Promise.resolve([])), [open]),
    failed,
  );
  const { data: base } = useAsyncData(getBaseCurrency, failed);
  const cur = base ?? "";
  const m = (v: string) => money(v, cur, i18n.language);
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("assets.depreciation.title")}
    >
      <div className="ui-page-body">
        {canConfigure && (
          <RunDepreciation
            currency={cur}
            onDone={() => setTick((n) => n + 1)}
          />
        )}
        <h3 className="mb-2 font-semibold">
          {t("assets.depreciation.byCategory")}
        </h3>
        <table className="mb-6 w-full text-sm">
          <thead>
            <tr className="text-left">
              <th>{t("assets.name")}</th>
              <th>{t("assets.depreciation.count")}</th>
              <th>{t("assets.register.cost")}</th>
              <th>{t("assets.register.depreciated")}</th>
              <th>{t("assets.register.bookValue")}</th>
            </tr>
          </thead>
          <tbody>
            {(summary.data?.r ?? []).map((c) => (
              <tr key={c.categoryId}>
                <td>
                  {c.code} {c.name}
                </td>
                <td>{c.assets}</td>
                <td>{m(c.costMinor)}</td>
                <td>{m(c.depreciatedMinor)}</td>
                <td>{m(c.bookValueMinor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3 className="mb-2 font-semibold">{t("assets.depreciation.runs")}</h3>
        {(runs.data?.r ?? []).length === 0 && (
          <p>{t("assets.depreciation.empty")}</p>
        )}
        {(runs.data?.r ?? []).map((r) => (
          <div key={r.id} className="mb-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setOpen(open === r.id ? null : r.id)}
            >
              {r.periodEnd}: {m(r.totalMinor)}
            </Button>
            <PdfButton
              path={`/assets/depreciation/runs/${r.id}/pdf`}
              variant="ghost"
            />
            {open === r.id && (
              <ul className="ml-4 text-sm">
                {(lines.data ?? []).map((l) => (
                  <li key={`${l.assetNo}-${l.toDate}`}>
                    {l.assetNo} {l.name}: {m(l.amountMinor)} (
                    {t("assets.register.bookValue")} {m(l.bookValueAfterMinor)})
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
