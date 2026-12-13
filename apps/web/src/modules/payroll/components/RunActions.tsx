import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useToast } from "@boilerplate/ui-common";
import {
  applyRecoveries,
  approveRun,
  lockRun,
  paymentFile,
  type PayRunDetail,
} from "../api/payroll";
import { saveBlob } from "./money";

/** Approve (posts the journal), lock, and the bank payment file. The key is kept so a retry cannot post twice. */
export function RunActions({
  run,
  onChanged,
}: {
  run: PayRunDetail;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const key = useRef(`payroll-approve-${crypto.randomUUID()}`);

  async function go(work: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await work();
      showToast(t(done), "success");
      onChanged();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("payroll.loadFailed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-4 flex gap-2">
      {run.status === "draft" && (
        <Button
          variant="primary"
          disabled={busy}
          onClick={() =>
            void go(async () => {
              const r = await approveRun(run.id, key.current);
              if (r.recoveries.failed.length)
                showToast(
                  t("payroll.runs.recoveryFailed", {
                    n: r.recoveries.failed.length,
                  }),
                  "error",
                );
            }, "payroll.runs.approved")
          }
        >
          {t("payroll.runs.approve")}
        </Button>
      )}
      {run.status === "approved" && (
        <Button
          variant="primary"
          disabled={busy}
          onClick={() => void go(() => lockRun(run.id), "payroll.runs.locked")}
        >
          {t("payroll.runs.lock")}
        </Button>
      )}
      {run.status !== "draft" &&
        run.loanRecoveries.some((r) => !r.appliedAt) && (
          <Button
            disabled={busy}
            onClick={() =>
              void go(
                () => applyRecoveries(run.id),
                "payroll.runs.recoveryRetried",
              )
            }
          >
            {t("payroll.runs.retryRecoveries")}
          </Button>
        )}
      {run.status !== "draft" && (
        <Button
          disabled={busy}
          onClick={() =>
            void go(
              async () =>
                saveBlob(await paymentFile(run.id), `salary-${run.month}.csv`),
              "payroll.runs.fileReady",
            )
          }
        >
          {t("payroll.runs.paymentFile")}
        </Button>
      )}
    </div>
  );
}
