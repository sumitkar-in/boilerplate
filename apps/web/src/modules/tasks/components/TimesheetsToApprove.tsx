import type { TaskTimesheet } from "@boilerplate/contracts";
import { Button } from "@boilerplate/ui-common";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { decideApproval, listTimesheetsToApprove } from "../api";
import { useAction } from "../hooks/useAction";
import { formatDate } from "./format";
import { TimesheetEntries } from "./TimesheetEntries";

export function TimesheetsToApprove() {
  const { t } = useTranslation();
  const run = useAction();
  const [rows, setRows] = useState<TaskTimesheet[]>([]);
  const reload = useCallback(async () => {
    await run(async () => setRows(await listTimesheetsToApprove()));
  }, [run]);
  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);

  // The sheet is marked by the worker just after the decision, so it leaves the list here first.
  const decide = (sheet: TaskTimesheet, decision: "approve" | "reject") =>
    void run(
      () => decideApproval(sheet.approvalRequestId!, decision),
      t("tasks.approval.decided"),
    ).then((ok) => {
      if (ok) setRows((all) => all.filter((s) => s.id !== sheet.id));
    });

  if (!rows.length) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2>{t("tasks.timesheets.toApprove")}</h2>
      {rows.map((sheet) => (
        <article key={sheet.id} className="card flex flex-col gap-2">
          <h3>
            {sheet.employeeName} · {formatDate(sheet.weekStart)}
          </h3>
          <TimesheetEntries entries={sheet.entries} />
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={() => decide(sheet, "approve")}
            >
              {t("tasks.approval.approve")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => decide(sheet, "reject")}
            >
              {t("tasks.approval.reject")}
            </Button>
          </div>
        </article>
      ))}
    </section>
  );
}
