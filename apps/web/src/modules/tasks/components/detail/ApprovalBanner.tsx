import { Button } from "@boilerplate/ui-common";
import { useTranslation } from "react-i18next";
import { decideApproval, type TaskDetail, type TaskStatusRow } from "../../api";
import { useAction } from "../../hooks/useAction";

/** Says the task is waiting, and lets whoever may decide do so. */
export function ApprovalBanner({
  task,
  statuses,
  reload,
}: {
  task: TaskDetail;
  statuses: TaskStatusRow[];
  reload: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const waiting = task.pendingApproval;
  if (!waiting) return null;
  const name =
    statuses.find((s) => s.key === waiting.toStatus)?.name ?? waiting.toStatus;
  // The move is made by the worker just after the decision, so the page may need a moment.
  const decide = (decision: "approve" | "reject") =>
    void run(
      () => decideApproval(waiting.requestId, decision),
      t("tasks.approval.decided"),
    ).then(reload);
  return (
    <div role="status" className="card flex flex-wrap items-center gap-2">
      <span className="flex-1">
        {t("tasks.approval.waiting", { status: name })}
      </span>
      {waiting.canDecide && (
        <>
          <Button size="sm" variant="primary" onClick={() => decide("approve")}>
            {t("tasks.approval.approve")}
          </Button>
          <Button size="sm" variant="outline" onClick={() => decide("reject")}>
            {t("tasks.approval.reject")}
          </Button>
        </>
      )}
    </div>
  );
}
