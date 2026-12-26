import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Play } from "lucide-react";
import { Button, useAccess } from "@boilerplate/ui-common";
import { listRuns, type PayRun } from "../api/payroll";
import { col } from "../components/col";
import { ListPage } from "../components/ListPage";
import { ComplianceDues } from "../components/ComplianceDues";
import { money } from "../components/money";
import { PrepareRunModal } from "../components/PrepareRunModal";

export function RunsPage() {
  const { t, i18n } = useTranslation();
  const { canConfigure } = useAccess();
  const navigate = useNavigate();
  const [preparing, setPreparing] = useState<(() => Promise<unknown>) | null>(
    null,
  );
  const columns = useMemo(() => {
    const m = (v: string, r: PayRun) => money(v, r.currency, i18n.language);
    return [
      col<PayRun>("month", t("payroll.runs.month"), (r) =>
        r.kind === "settlement"
          ? `${r.month} · ${t("payroll.runs.settlement")}: ${r.employeeName}`
          : r.month,
      ),
      col<PayRun>("status", t("payroll.status"), (r) =>
        t(`payroll.statuses.${r.status}`),
      ),
      col<PayRun>("gross", t("payroll.runs.gross"), (r) =>
        m(r.totalGrossMinor, r),
      ),
      col<PayRun>("net", t("payroll.runs.net"), (r) => m(r.totalNetMinor, r)),
      col<PayRun>("employer", t("payroll.runs.employer"), (r) =>
        m(r.totalEmployerMinor, r),
      ),
    ];
  }, [t, i18n.language]);
  return (
    <>
      <ComplianceDues />
      <ListPage<PayRun>
        i18n="payroll.runs"
        load={listRuns}
        columns={columns}
        rowKey={(r) => r.id}
        toolbar={(reload) =>
          canConfigure ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setPreparing(() => reload)}
            >
              <Play size={14} aria-hidden="true" />
              {t("payroll.runs.prepare")}
            </Button>
          ) : undefined
        }
        actions={(r) => (
          <Button size="sm" variant="ghost" onClick={() => navigate(r.id)}>
            {t("payroll.open")}
          </Button>
        )}
      />
      {preparing && (
        <PrepareRunModal
          onClose={() => setPreparing(null)}
          onDone={(run) => {
            void preparing();
            navigate(run.id);
          }}
        />
      )}
    </>
  );
}
