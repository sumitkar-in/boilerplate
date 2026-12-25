import { useTranslation } from "react-i18next";
import { Button, useToast } from "@boilerplate/ui-common";
import { paymentFileAgain, type PayRunDetail } from "../api/payroll";
import { saveBlob } from "./money";

/** The bank files made for a run; each can be downloaded again without paying anyone twice. */
export function PaymentBatches({ run }: { run: PayRunDetail }) {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  if (!run.paymentBatches.length) return null;

  async function again(id: string) {
    try {
      saveBlob(await paymentFileAgain(run.id, id), `salary-${run.month}.csv`);
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("payroll.loadFailed"),
        "error",
      );
    }
  }

  return (
    <ul className="mb-4">
      {run.paymentBatches.map((b) => (
        <li key={b.id} className="flex items-center gap-2">
          {t("payroll.runs.batch", {
            date: new Date(b.createdAt).toLocaleString(i18n.language),
            count: b.employeeIds.length,
          })}
          <Button size="sm" variant="ghost" onClick={() => void again(b.id)}>
            {t("payroll.runs.downloadAgain")}
          </Button>
        </li>
      ))}
    </ul>
  );
}
