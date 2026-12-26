import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Card,
  DateInput,
  MoneyDisplay,
  Select,
  useToast,
} from "@boilerplate/ui-common";
import {
  getYearCloses,
  previewYearClose,
  requestYearClose,
  setFiscalStartMonth,
  type YearClosePreview,
} from "../../api";
import { useLoad } from "../../hooks";
import { YearCloseRow } from "./YearCloseRow";

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

type Props = { currency: string | null; canConfigure: boolean };

/** Closing a fiscal year: the year's start month, a preview of the result, the request, and the history. */
export function YearCloseCard({ currency, canConfigure }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const state = useLoad(getYearCloses);
  const [yearEnd, setYearEnd] = useState("");
  const [preview, setPreview] = useState<YearClosePreview | null>(null);
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async (action: () => Promise<unknown>, doneKey: string) => {
      setBusy(true);
      try {
        await action();
        showToast(t(doneKey), "success");
        setPreview(null);
        await state.reload();
      } catch (e) {
        showToast(
          e instanceof Error ? e.message : t("accounting.loadFailed"),
          "error",
        );
      } finally {
        setBusy(false);
      }
    },
    [showToast, state, t],
  );
  const data = state.data;
  if (!data) return null;
  const latestClosed = data.closes.find((c) => c.status === "closed")?.id;
  const open = data.closes.some((c) => c.status === "pending");

  return (
    <Card title={t("accounting.yearClose.title")}>
      <div className="flex flex-col gap-4">
        <p className="m-0 text-xs text-[var(--text-muted)]">
          {t("accounting.yearClose.hint")}
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <Select
            label={t("accounting.yearClose.startMonth")}
            value={String(data.startMonth)}
            disabled={!canConfigure || busy || data.closes.length > 0}
            options={MONTHS.map((m) => ({
              value: String(m),
              label: new Date(2000, m - 1, 1).toLocaleString(undefined, {
                month: "long",
              }),
            }))}
            onChange={(e) =>
              void run(
                () => setFiscalStartMonth(Number(e.target.value)),
                "accounting.yearClose.startSaved",
              )
            }
          />
          <DateInput
            label={t("accounting.yearClose.yearEnd")}
            value={yearEnd}
            onChange={(v) => {
              setYearEnd(v);
              setPreview(null);
            }}
          />
          <Button
            variant="ghost"
            disabled={!yearEnd || busy}
            onClick={() =>
              void previewYearClose(yearEnd)
                .then(setPreview)
                .catch((e: unknown) =>
                  showToast(
                    e instanceof Error ? e.message : t("accounting.loadFailed"),
                    "error",
                  ),
                )
            }
          >
            {t("accounting.yearClose.preview")}
          </Button>
        </div>
        {preview && (
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-[var(--border)] px-3 py-2">
            <span>{t("accounting.yearClose.result")}</span>
            <MoneyDisplay
              minorUnits={preview.profitMinor}
              currency={currency ?? undefined}
            />
            <span className="text-xs text-[var(--text-muted)]">
              {t("accounting.yearClose.branches", { count: preview.branches })}
            </span>
            {Object.values(preview.blockers).some(Boolean) && (
              <p role="alert" className="w-full text-sm">
                {t("accounting.yearClose.blocked", preview.blockers)}
              </p>
            )}
            {preview.warnings.unreconciledLines > 0 && (
              <p className="w-full text-sm">
                {t("accounting.years.unreconciled", {
                  count: preview.warnings.unreconciledLines,
                })}
              </p>
            )}
            {preview.warnings.openingDifferenceMinor !== "0" && (
              <p className="w-full text-sm">
                {t("accounting.years.openingDifference")}{" "}
                <MoneyDisplay
                  minorUnits={preview.warnings.openingDifferenceMinor}
                  currency={currency ?? undefined}
                />
              </p>
            )}
            {canConfigure && (
              <Button
                disabled={busy || open}
                onClick={() =>
                  void run(
                    () => requestYearClose(preview.yearEnd),
                    "accounting.yearClose.requested",
                  )
                }
              >
                {t("accounting.yearClose.request")}
              </Button>
            )}
          </div>
        )}
        {data.closes.length > 0 && (
          <ul className="flex flex-col gap-2">
            {data.closes.map((c) => (
              <YearCloseRow
                key={c.id}
                close={c}
                canReopen={c.id === latestClosed}
                canConfigure={canConfigure}
                busy={busy}
                run={(a, k) => void run(a, k)}
              />
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
