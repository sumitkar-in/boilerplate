import { CashierFilter } from "../components/CashierFilter";
import { useCallback } from "react";
import type { ServerTableQuery } from "@boilerplate/ui-common";
import { useBranchFilter } from "../components/useBranchFilter";
import { IndianRupee } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Button, ServerListPage, useAccess } from "@boilerplate/ui-common";
import { PdfButton } from "../../../core/components/PdfButton";
import { listBills, type Bill } from "../api/retail";
import {
  moneyColumn,
  statusColumn,
  textColumn,
} from "../components/billColumns";
import { ReturnModal } from "../components/returns/ReturnModal";
import { BillShare } from "../components/BillShare";
import { PaymentLinkModal } from "../components/PaymentLinkModal";

type Returning = { bill: Bill; reload: () => unknown } | null;

export function BillsPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const navigate = useNavigate();
  const [sharing, setSharing] = useState("");
  const [collecting, setCollecting] = useState("");
  const [returning, setReturning] = useState<Returning>(null);
  const branch = useBranchFilter<Bill>();
  const [cashierId, setCashierId] = useState("");
  const load = useCallback(
    (q: ServerTableQuery) => listBills(q, branch.branchId, cashierId),
    [branch.branchId, cashierId],
  );
  const columns = useMemo(
    () => [
      textColumn<Bill>("number", t("retail.number"), (r) => r.number),
      textColumn<Bill>("date", t("retail.date"), (r) => r.billDate),
      textColumn<Bill>(
        "cashier",
        t("retail.cashier.column"),
        (r) => r.cashierName ?? "",
      ),
      moneyColumn<Bill>(
        "tax",
        t("retail.tax"),
        (r) => r.taxMinor,
        (r) => r.currency,
      ),
      moneyColumn<Bill>(
        "total",
        t("retail.total"),
        (r) => r.totalMinor,
        (r) => r.currency,
      ),
      moneyColumn<Bill>(
        "returned",
        t("retail.returns.returned"),
        (r) => r.returnedMinor ?? "0",
        (r) => r.currency,
      ),
      {
        ...statusColumn<Bill>(t),
        // Returned item by item: the bill itself stays posted, the list says what happened to it.
        render: (r) =>
          statusColumn<Bill>(t).render?.(
            r.fullyReturned ? { ...r, status: "returned" } : r,
          ),
      },
    ],
    [t],
  );
  return (
    <>
      <ServerListPage<Bill>
        title={t("retail.bills.title")}
        emptyMessage={t("retail.bills.empty")}
        searchPlaceholder={t("retail.search")}
        loadFailed={t("retail.failed")}
        key={`${branch.branchId}:${cashierId}`}
        load={load}
        columns={[...columns, ...branch.columns]}
        toolbar={() => (
          <>
            {branch.filter()}
            <CashierFilter value={cashierId} onChange={setCashierId} />
          </>
        )}
        rowKey={(r) => r.id}
        actions={(r, reload) => (
          <div className="flex gap-1">
            {r.partyId && r.status === "posted" && (
              <Button
                variant="ghost"
                aria-label={t("retail.pay.collect")}
                title={t("retail.pay.collect")}
                onClick={() => setCollecting(r.id)}
              >
                <IndianRupee size={14} aria-hidden="true" />
              </Button>
            )}
            <PdfButton path={`/retail/bills/${r.id}/pdf`} variant="ghost" />
            <PdfButton
              path={`/retail/bills/${r.id}/invoice`}
              label={t("retail.billing.invoice")}
              variant="ghost"
            />
            <Button size="sm" variant="ghost" onClick={() => setSharing(r.id)}>
              {t("retail.share.button")}
            </Button>
            {canConfigure && r.status === "posted" && !r.fullyReturned && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => navigate(`../counter?reissue=${r.id}`)}
              >
                {t("retail.billing.reissue")}
              </Button>
            )}
            {canConfigure && r.status === "posted" && !r.fullyReturned && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setReturning({ bill: r, reload })}
              >
                {t("retail.bills.return")}
              </Button>
            )}
          </div>
        )}
      />
      {collecting && (
        <PaymentLinkModal
          billId={collecting}
          onClose={() => setCollecting("")}
        />
      )}
      {sharing && <BillShare id={sharing} onClose={() => setSharing("")} />}
      {returning && (
        <ReturnModal
          kind="sales"
          id={returning.bill.id}
          onClose={() => setReturning(null)}
          onDone={() => void returning.reload()}
        />
      )}
    </>
  );
}
