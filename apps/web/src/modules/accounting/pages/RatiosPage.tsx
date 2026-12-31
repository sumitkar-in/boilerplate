import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { AsyncBoundary, Card, useAsyncData } from "@boilerplate/ui-common";
import type { Range } from "../api";
import { getRatios, RATIOS } from "../api/ratios";
import { RangeBar } from "../components/RangeBar";
import { useUrlRange } from "../components/useUrlRange";

export function RatiosPage() {
  const { t } = useTranslation();
  const fromUrl = useUrlRange();
  const [range, setRange] = useState<Range>(fromUrl);
  const load = useCallback(() => getRatios(range), [range]);
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );
  return (
    <section
      className="flex flex-col gap-4"
      aria-label={t("accounting.reportList.names.ratios")}
    >
      <RangeBar onApply={setRange} />
      <AsyncBoundary
        loading={loading}
        error={error}
        onRetry={() => void reload()}
        errorTitle={t("accounting.loadFailed")}
        retryLabel={t("accounting.documents.retry")}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {RATIOS.map((key) => (
            <Card key={key} title={t(`accounting.ratios.${key}`)}>
              <p className="text-lg font-semibold">
                {data?.ratios[key] ?? "—"}
              </p>
            </Card>
          ))}
        </div>
      </AsyncBoundary>
    </section>
  );
}
