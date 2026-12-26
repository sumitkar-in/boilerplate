import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { AsyncBoundary, Modal, useAsyncData } from "@boilerplate/ui-common";
import { recurringRuns } from "../../api/recurring";

type Props = { id: string; onClose: () => void };

/** Each date the schedule has tried, and why one failed. */
export function RunsDialog({ id, onClose }: Props) {
  const { t } = useTranslation();
  const load = useCallback(() => recurringRuns(id), [id]);
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );
  return (
    <Modal isOpen onClose={onClose} title={t("accounting.recurring.history")}>
      <AsyncBoundary
        loading={loading}
        error={error}
        onRetry={() => void reload()}
        errorTitle={t("accounting.loadFailed")}
        retryLabel={t("accounting.documents.retry")}
      >
        {data?.length === 0 && <p>{t("accounting.recurring.noRuns")}</p>}
        <ul className="flex flex-col gap-1 text-sm">
          {data?.map((run) => (
            <li key={run.id}>
              {run.dueDate}: {run.error ?? t("accounting.recurring.made")}
            </li>
          ))}
        </ul>
      </AsyncBoundary>
    </Modal>
  );
}
