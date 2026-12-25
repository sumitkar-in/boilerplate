import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useToast } from "@boilerplate/ui-common";
import {
  allPayslips,
  applyRecoveries,
  discardRun,
  ecrFile,
  approveRun,
  lockRun,
  paymentFile,
  salaryRegister,
  type PayRunDetail,
} from "../api/payroll";
import { CompanyPicker } from "./CompanyPicker";
import { correctPastMonths } from "./correctPastMonths";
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
  const [company, setCompany] = useState("main");
  const key = useRef(`payroll-approve-${crypto.randomUUID()}`);

  async function go(work: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await work();
      showToast(t(done), "success");
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("payroll.loadFailed"),
        "error",
      );
    } finally {
      setBusy(false);
      // A failed step can still have changed the run, such as a bank file whose job failed.
      onChanged();
    }
  }

  /** A correction covers one month; later ones are prepared once it is approved. */
  async function correctLater() {
    const [year, month] = run.month.split("-").map(Number);
    const note = await correctPastMonths(
      new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10),
      run.payslips.map((p) => p.employeeId),
      t,
    );
    showToast(note?.text ?? t("payroll.runs.noLater"), note?.type ?? "success");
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
      {run.status === "draft" && run.kind === "settlement" && (
        <Button
          disabled={busy}
          onClick={() =>
            void go(() => discardRun(run.id), "payroll.runs.discarded")
          }
        >
          {t("payroll.runs.discard")}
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
      {run.kind === "supplementary" && run.status !== "draft" && (
        <Button disabled={busy} onClick={() => void correctLater()}>
          {t("payroll.runs.correctLater")}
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
      <Button
        disabled={busy}
        onClick={() =>
          void go(
            async () =>
              saveBlob(
                await salaryRegister(run.id),
                `register-${run.month}.csv`,
              ),
            "payroll.runs.fileReady",
          )
        }
      >
        {t("payroll.runs.register")}
      </Button>
      {run.status !== "draft" && (
        <Button
          disabled={busy}
          onClick={() =>
            void go(
              async () =>
                (await allPayslips(run.id)).forEach((file, i) =>
                  saveBlob(file, `payslips-${run.month}-${i + 1}.pdf`),
                ),
              "payroll.runs.fileReady",
            )
          }
        >
          {t("payroll.runs.allPayslips")}
        </Button>
      )}
      {run.status !== "draft" && (
        <CompanyPicker value={company} onChange={setCompany} />
      )}
      {run.status !== "draft" && (
        <Button
          disabled={busy}
          onClick={() =>
            void go(
              async () =>
                saveBlob(
                  await ecrFile(run.month, company),
                  `ecr-${run.month}.txt`,
                ),
              "payroll.runs.fileReady",
            )
          }
        >
          {t("payroll.runs.ecr")}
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
