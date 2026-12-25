import { useTranslation } from "react-i18next";
import { Check, X } from "lucide-react";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { decideClaim, waitingClaims } from "../api/claims";
import { ReceiptButton } from "./ReceiptButton";

/** Claims the signed-in person is asked to decide. */
export function WaitingClaims() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const { data, reload } = useAsyncData(waitingClaims, failed);
  if (!data?.rows.length) return null;

  async function act(id: string, decision: "approve" | "reject") {
    try {
      await decideClaim(id, decision);
      showToast(t("payroll.saved"), "success");
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
    await reload();
  }

  return (
    <section aria-label={t("payroll.claims.waiting")}>
      <h3>{t("payroll.claims.waiting")}</h3>
      <ul>
        {data.rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-2">
            <span>{r.title}</span>
            <ReceiptButton id={r.subjectId} />
            <Button size="sm" onClick={() => void act(r.id, "approve")}>
              <Check size={14} aria-hidden="true" />
              {t("payroll.claims.approve")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void act(r.id, "reject")}
            >
              <X size={14} aria-hidden="true" />
              {t("payroll.claims.reject")}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
