import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { decideLoan, loanReport, waitingLoans } from "../api/loans";
import { money } from "./money";

/** Loans waiting for this person's decision, and what the loans add up to. */
export function LoanOverview() {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const failed = t("loans.loadFailed");
  const { data: report } = useAsyncData(loanReport, failed);
  const { data: waiting, reload } = useAsyncData(waitingLoans, failed);
  const m = (v: string, c: string) => money(v, c, i18n.language);

  async function decide(id: string, decision: "approve" | "reject") {
    try {
      await decideLoan(id, decision);
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  return (
    <div className="mb-4">
      {waiting?.rows.map((r) => (
        <p key={r.id}>
          {r.title}{" "}
          <Button size="sm" onClick={() => void decide(r.id, "approve")}>
            {t("loans.approval.approve")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void decide(r.id, "reject")}
          >
            {t("loans.approval.reject")}
          </Button>
        </p>
      ))}
      <ul aria-label={t("loans.report.title")}>
        {report?.totals.map((x) => (
          <li key={`${x.kind}:${x.status}:${x.currency}`}>
            {t("loans.report.line", {
              kind: t(`loans.kinds.${x.kind}`),
              status: t(`loans.statuses.${x.status}`),
              n: x.loans,
              principal: m(x.principalMinor, x.currency),
              outstanding: m(x.outstandingMinor, x.currency),
            })}
          </li>
        ))}
        {report?.overdue.map((x) => (
          <li key={`${x.kind}:${x.currency}`}>
            {t("loans.report.overdue", {
              kind: t(`loans.kinds.${x.kind}`),
              amount: m(x.amountMinor, x.currency),
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}
