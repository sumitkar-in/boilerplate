import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  AsyncBoundary,
  Button,
  Card,
  useAccess,
  useAsyncData,
} from "@boilerplate/ui-common";
import { getIntegration, retryEvent } from "../api/integration";
import { useRun } from "../components/tds/useRun";

/** What stops postings arriving, and events that did not. */
export function IntegrationPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const run = useRun();
  const { data, loading, error, reload } = useAsyncData(
    getIntegration,
    t("accounting.loadFailed"),
  );
  const missing = data
    ? [
        ...(data.baseCurrency
          ? []
          : [t("accounting.integration.baseCurrency")]),
        ...data.missingVoucherKinds.map(
          (k) =>
            `${t("accounting.integration.voucherType")}: ${t(`accounting.voucherTypes.kinds.${k}`)}`,
        ),
        ...data.missingSystemLedgers.map(
          (r) => `${t("accounting.integration.systemLedger")}: ${r}`,
        ),
      ]
    : [];

  async function retry(id: string) {
    if (await run(() => retryEvent(id))) await reload();
  }

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.integration.title")}
    >
      <div className="flex flex-col gap-4 p-4 text-sm">
        <AsyncBoundary
          loading={loading}
          error={error}
          onRetry={() => void reload()}
          errorTitle={t("accounting.loadFailed")}
          retryLabel={t("accounting.documents.retry")}
        >
          <Card title={t("accounting.integration.setup")}>
            {missing.length === 0 && <p>{t("accounting.integration.ready")}</p>}
            <ul>
              {missing.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </Card>
          <Card title={t("accounting.integration.modules")}>
            <ul>
              {data?.sources.map((s) => (
                <li key={s.module}>
                  {t(`accounting.integration.moduleNames.${s.module}`)}:{" "}
                  {s.missing.length
                    ? s.missing
                        .map((m) => t(`accounting.integration.sources.${m}`))
                        .join(", ")
                    : t("accounting.integration.moduleReady")}
                </li>
              ))}
            </ul>
          </Card>
          <Card title={t("accounting.integration.unposted")}>
            {data?.unposted.length === 0 && (
              <p>{t("accounting.integration.noUnposted")}</p>
            )}
            <ul>
              {data?.unposted.map((u) => (
                <li key={u.status}>
                  {t(`accounting.integration.draftStatus.${u.status}`)}: {u.n}
                </li>
              ))}
            </ul>
            <Link to="../expenses">{t("accounting.tabs.expenses")}</Link>
          </Card>
          <Card title={t("accounting.integration.failed")}>
            {data?.failedEvents.length === 0 && (
              <p>{t("accounting.integration.noFailed")}</p>
            )}
            <ul className="flex flex-col gap-2">
              {data?.failedEvents.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-2">
                  <span>
                    {e.eventType} · {e.createdAt.slice(0, 10)} · {e.attempts}{" "}
                    {t("accounting.integration.attempts")}
                  </span>
                  {e.status === "dead" ? (
                    canConfigure && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void retry(e.id)}
                      >
                        {t("accounting.integration.retry")}
                      </Button>
                    )
                  ) : (
                    <span>{t("accounting.integration.retrying")}</span>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </AsyncBoundary>
      </div>
    </section>
  );
}
