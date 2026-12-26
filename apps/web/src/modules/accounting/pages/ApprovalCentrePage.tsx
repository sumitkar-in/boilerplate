import { useTranslation } from "react-i18next";
import { AsyncBoundary, useAsyncData, useToast } from "@boilerplate/ui-common";
import {
  decideLock,
  pendingApprovals,
  type PendingItem,
} from "../api/approvals";
import { decideRequest } from "../api/drafts";
import { DelegationCard } from "../components/approvals/DelegationCard";
import { PendingCard } from "../components/approvals/PendingCard";

export function ApprovalCentrePage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("accounting.loadFailed");
  const { data, loading, error, reload } = useAsyncData(
    pendingApprovals,
    failed,
  );

  async function decide(item: PendingItem, decision: "approve" | "reject") {
    try {
      if (item.type === "period-lock")
        await decideLock(item.requestId, decision);
      else await decideRequest(item.requestId, decision, "");
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.chart.saveFailed"),
        "error",
      );
    }
  }

  return (
    <AsyncBoundary
      loading={loading}
      error={error}
      onRetry={() => void reload()}
      errorTitle={failed}
      retryLabel={t("accounting.documents.retry")}
    >
      <section
        className="flex flex-col gap-3"
        aria-label={t("accounting.approvals.title")}
      >
        <DelegationCard />
        {data?.length === 0 && (
          <p className="text-sm">{t("accounting.approvals.none")}</p>
        )}
        {data?.map((item) => (
          <PendingCard
            key={`${item.type}:${item.id}`}
            item={item}
            onDecide={(d) => void decide(item, d)}
          />
        ))}
      </section>
    </AsyncBoundary>
  );
}
