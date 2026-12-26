import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAccess } from "@boilerplate/ui-common";
import { claimPage, type ClaimRow } from "../api/claims";
import { claimColumns } from "../claimColumns";
import { ClaimCategories } from "../components/ClaimCategories";
import { ClaimReport } from "../components/ClaimReport";
import { col, drawn } from "../components/col";
import { ListPage } from "../components/ListPage";
import { PayClaimModal } from "../components/PayClaimModal";
import { ReceiptButton } from "../components/ReceiptButton";
import { WaitingClaims } from "../components/WaitingClaims";

export function ClaimsPage() {
  const { t, i18n } = useTranslation();
  const { canConfigure } = useAccess();
  const [paying, setPaying] = useState<ClaimRow | null>(null);
  const [paid, setPaid] = useState(0);
  const columns = [
    col<ClaimRow>(
      "who",
      t("payroll.adjustments.employee"),
      (r) => r.employeeName,
    ),
    ...claimColumns<ClaimRow>(t, i18n.language),
    drawn<ClaimRow>("act", "", (r) => (
      <div className="flex gap-1">
        {r.documentId && <ReceiptButton id={r.id} />}
        {canConfigure && r.kind === "advance" && r.status === "approved" && (
          <Button size="sm" onClick={() => setPaying(r)}>
            {t("payroll.claims.pay")}
          </Button>
        )}
      </div>
    )),
  ];
  return (
    <>
      <WaitingClaims />
      {canConfigure && <ClaimCategories />}
      <ListPage<ClaimRow>
        key={paid}
        i18n="payroll.claims"
        load={claimPage}
        columns={columns}
        rowKey={(r) => r.id}
      />
      <ClaimReport />
      {paying && (
        <PayClaimModal
          claim={paying}
          onClose={() => setPaying(null)}
          onDone={() => setPaid((n) => n + 1)}
        />
      )}
    </>
  );
}
