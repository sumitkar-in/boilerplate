import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AsyncBoundary,
  Button,
  Select,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { getGstr2b, importGstr2b, type Gstr2bStatus } from "../api/gstr2b";
import { Gstr2bTable } from "../components/reconciliation/Gstr2bTable";
import { fileContent } from "../components/reconciliation/fileContent";

const PAGE = 50;
const STATUSES: Gstr2bStatus[] = [
  "matched",
  "mismatched",
  "only_books",
  "only_2b",
];
const thisMonth = () => new Date().toISOString().slice(0, 7);

export function Gstr2bPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { showToast } = useToast();
  const [period, setPeriod] = useState(thisMonth);
  const [status, setStatus] = useState("");
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const load = useCallback(
    () =>
      getGstr2b({
        period,
        status: status || undefined,
        limit: PAGE,
        offset,
      }),
    [period, status, offset],
  );
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );

  async function upload(file: File) {
    setBusy(true);
    try {
      await importGstr2b(period, await fileContent(file));
      showToast(t("accounting.gstr2b.imported"), "success");
      setOffset(0);
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
    }
    setBusy(false);
  }

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.gstr2b.title")}
    >
      <div className="flex flex-col gap-3 p-4 text-sm">
        <p>{t("accounting.gstr2b.hint")}</p>
        <div className="flex flex-wrap items-end gap-3">
          <label>
            {t("accounting.gstr2b.period")}
            <input
              type="month"
              className="ui-input"
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value || thisMonth());
                setOffset(0);
              }}
            />
          </label>
          <Select
            label={t("accounting.drafts.status")}
            value={status}
            options={[
              { value: "", label: t("accounting.budgets.all") },
              ...STATUSES.map((s) => ({
                value: s,
                label: `${t(`accounting.gstr2b.statuses.${s}`)} (${data?.counts[s] ?? 0})`,
              })),
            ]}
            onChange={(e) => {
              setStatus(e.target.value);
              setOffset(0);
            }}
          />
          {canConfigure && (
            <label>
              {t("accounting.gstr2b.file")}
              <input
                type="file"
                accept=".csv,.xlsx"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void upload(file);
                }}
              />
            </label>
          )}
        </div>
        <AsyncBoundary
          loading={loading}
          error={error}
          onRetry={() => void reload()}
          errorTitle={t("accounting.loadFailed")}
          retryLabel={t("accounting.documents.retry")}
        >
          {data && <Gstr2bTable report={data} />}
          {data && data.total > PAGE && (
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="ghost"
                disabled={offset === 0}
                onClick={() => setOffset(offset - PAGE)}
              >
                {t("accounting.gstr2b.previous")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={offset + PAGE >= data.total}
                onClick={() => setOffset(offset + PAGE)}
              >
                {t("accounting.gstr2b.next")}
              </Button>
            </div>
          )}
        </AsyncBoundary>
      </div>
    </section>
  );
}
