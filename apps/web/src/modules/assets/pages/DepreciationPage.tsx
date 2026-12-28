import { PdfButton } from "../../../core/components/PdfButton";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Button,
  Card,
  useAccess,
  useAsyncData,
  useToast,
  type AdvancedTableColumn,
  ConfirmDialog,
} from "@boilerplate/ui-common";
import {
  getBaseCurrency,
  getSettings,
  getSummary,
  listRuns,
  reverseRun,
  runLines,
  type CategorySummary,
} from "../api/assets";
import { money } from "../components/money";
import { RunApproval } from "../components/RunApproval";
import { RunDepreciation } from "../components/RunDepreciation";

/** Run depreciation, see the register by category and read what each run booked. */
export function DepreciationPage() {
  const { t, i18n } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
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
  const settings = useAsyncData(
    useCallback(() => getSettings().then((r) => ({ r, tick })), [tick]),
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
  const [reversing, setReversing] = useState<string | null>(null);
  async function reverse(id: string) {
    try {
      await reverseRun(id);
      setTick((n) => n + 1);
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }
  // Only the latest run that still stands can be reversed.
  const latest = runs.data?.r.find((r) => !r.reversedAt)?.id;
  const categoryColumns: AdvancedTableColumn<CategorySummary>[] = [
    {
      key: "name",
      title: t("assets.name"),
      render: (c) => `${c.code} ${c.name}`,
    },
    { key: "assets", title: t("assets.depreciation.count") },
    {
      key: "costMinor",
      title: t("assets.register.cost"),
      render: (c) => m(c.costMinor),
    },
    {
      key: "depreciatedMinor",
      title: t("assets.register.depreciated"),
      render: (c) => m(c.depreciatedMinor),
    },
    {
      key: "bookValueMinor",
      title: t("assets.register.bookValue"),
      render: (c) => m(c.bookValueMinor),
    },
  ];

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("assets.depreciation.title")}
    >
      <div className="flex flex-col gap-4 p-4">
        {canConfigure && (
          <Card>
            <RunDepreciation
              currency={cur}
              needsApproval={settings.data?.r.depreciationApproval}
              onDone={() => setTick((n) => n + 1)}
            />
            <RunApproval
              version={tick}
              onPosted={() => setTick((n) => n + 1)}
              onSetting={() => setTick((n) => n + 1)}
            />
          </Card>
        )}

        <Card title={t("assets.depreciation.byCategory")}>
          <AdvancedDataTable
            data={summary.data?.r ?? []}
            columns={categoryColumns}
            rowKey={(c) => c.categoryId}
            isLoading={summary.loading}
          />
        </Card>

        <Card title={t("assets.depreciation.runs")}>
          {(runs.data?.r ?? []).length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              {t("assets.depreciation.empty")}
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {(runs.data?.r ?? []).map((r) => (
                <div
                  key={r.id}
                  className="rounded border border-[var(--border)] p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setOpen(open === r.id ? null : r.id)}
                    >
                      {r.periodEnd}: {m(r.totalMinor)}
                    </Button>
                    {r.reversedAt && (
                      <span className="text-sm">
                        {t("assets.depreciation.reversed")}
                      </span>
                    )}
                    {canConfigure && r.id === latest && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setReversing(r.id)}
                      >
                        {t("assets.depreciation.reverse")}
                      </Button>
                    )}
                    <PdfButton
                      path={`/assets/depreciation/runs/${r.id}/pdf`}
                      variant="ghost"
                    />
                  </div>
                  {open === r.id && (
                    <ul className="mt-2 ml-4 flex flex-col gap-1 text-sm text-[var(--text-muted)]">
                      {(lines.data ?? []).map((l) => (
                        <li key={`${l.assetNo}-${l.toDate}`}>
                          {l.assetNo} {l.name}: {m(l.amountMinor)} (
                          {t("assets.register.bookValue")}{" "}
                          {m(l.bookValueAfterMinor)})
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
      <ConfirmDialog
        danger
        isOpen={!!reversing}
        title={t("assets.depreciation.reverse")}
        message={t("assets.depreciation.confirmReverse")}
        confirmLabel={t("assets.depreciation.reverse")}
        cancelLabel={t("assets.cancel")}
        onCancel={() => setReversing(null)}
        onConfirm={() => {
          const id = reversing!;
          setReversing(null);
          void reverse(id);
        }}
      />
    </section>
  );
}
