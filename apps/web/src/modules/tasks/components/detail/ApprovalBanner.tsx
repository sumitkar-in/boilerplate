import { Button } from "@boilerplate/ui-common";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { decideApproval, type TaskDetail, type TaskStatusRow } from "../../api";
import { useAction } from "../../hooks/useAction";
import { useBusy } from "../../hooks/useBusy";

/** How often, and how many times, to look for the decided move: the worker may take a full sweep, 30 s by default. */
const LOOK_MS = 3000;
const LOOKS = 30;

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
  const { busy, once } = useBusy();
  const [decided, setDecided] = useState("");
  const [looks, setLooks] = useState(0);
  // The worker makes the move just after the decision, so the page keeps looking for it.
  const following = !!waiting && decided === waiting.requestId && looks < LOOKS;
  useEffect(() => {
    if (!following) return;
    const timer = setTimeout(
      () => void reload().then(() => setLooks((n) => n + 1)),
      LOOK_MS,
    );
    return () => clearTimeout(timer);
  }, [following, looks, reload]);
  if (!waiting) return null;
  const name =
    statuses.find((s) => s.key === waiting.toStatus)?.name ?? waiting.toStatus;
  const decide = (decision: "approve" | "reject") =>
    void once(async () => {
      const ok = await run(
        () => decideApproval(waiting.requestId, decision),
        t("tasks.approval.decided"),
      );
      if (ok) {
        setLooks(0);
        setDecided(waiting.requestId);
      }
      await reload();
    });
  return (
    <div role="status" className="card flex flex-wrap items-center gap-2">
      <span className="flex-1">
        {decided === waiting.requestId
          ? t("tasks.approval.applying")
          : t("tasks.approval.waiting", { status: name })}
      </span>
      {waiting.canDecide && decided !== waiting.requestId && (
        <>
          <Button
            size="sm"
            variant="primary"
            disabled={busy}
            onClick={() => decide("approve")}
          >
            {t("tasks.approval.approve")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => decide("reject")}
          >
            {t("tasks.approval.reject")}
          </Button>
        </>
      )}
    </div>
  );
}
