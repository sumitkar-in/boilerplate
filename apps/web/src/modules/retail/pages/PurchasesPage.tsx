import { useCallback } from "react";
import type { ServerTableQuery } from "@boilerplate/ui-common";
import { useBranchFilter } from "../components/useBranchFilter";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { Button, ServerListPage, useAccess } from "@boilerplate/ui-common";
import { PdfButton } from "../../../core/components/PdfButton";
import { listPurchases, type Purchase } from "../api/retail";
import {
  moneyColumn,
  statusColumn,
  textColumn,
} from "../components/billColumns";
import { PurchaseModal } from "../components/PurchaseModal";
import { ReceiveModal } from "../components/ReceiveModal";
import { ReturnModal } from "../components/returns/ReturnModal";

export function PurchasesPage() {
  const { t } = useTranslation();
  const { canWrite, canConfigure } = useAccess();
  const [returning, setReturning] = useState<{
    id: string;
    reload: () => unknown;
  } | null>(null);
  const [adding, setAdding] = useState<(() => unknown) | null>(null);
  const [receiving, setReceiving] = useState<{
    id: string;
    reload: () => unknown;
  } | null>(null);
  const branch = useBranchFilter<Purchase>();
  const load = useCallback(
    (q: ServerTableQuery) => listPurchases(q, branch.branchId),
    [branch.branchId],
  );
  const columns = useMemo(
    () => [
      textColumn<Purchase>("number", t("retail.number"), (r) => r.number),
      textColumn<Purchase>(
        "supplierBill",
        t("retail.purchases.supplierBill"),
        (r) => r.supplierBillNo,
      ),
      textColumn<Purchase>("date", t("retail.date"), (r) => r.purchaseDate),
      moneyColumn<Purchase>(
        "total",
        t("retail.total"),
        (r) => r.totalMinor,
        (r) => r.currency,
      ),
      moneyColumn<Purchase>(
        "returned",
        t("retail.returns.returned"),
        (r) => r.returnedMinor ?? "0",
        (r) => r.currency,
      ),
      statusColumn<Purchase>(t),
    ],
    [t],
  );
  return (
    <>
      <ServerListPage<Purchase>
        title={t("retail.purchases.title")}
        emptyMessage={t("retail.purchases.empty")}
        searchPlaceholder={t("retail.search")}
        loadFailed={t("retail.failed")}
        key={branch.branchId}
        load={load}
        columns={[...columns, ...branch.columns]}
        rowKey={(r) => r.id}
        toolbar={(reload) => (
          <>
            {branch.filter()}
            {canWrite ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setAdding(() => reload)}
              >
                <Plus size={14} aria-hidden="true" />
                {t("retail.purchases.new")}
              </Button>
            ) : undefined}
          </>
        )}
        actions={(r, reload) => (
          <div className="flex gap-1">
            <PdfButton path={`/retail/purchases/${r.id}/pdf`} variant="ghost" />
            {canWrite && r.status !== "received" && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setReceiving({ id: r.id, reload })}
              >
                {t("retail.purchases.receive")}
              </Button>
            )}
            {canConfigure && r.status !== "open" && !r.fullyReturned && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setReturning({ id: r.id, reload })}
              >
                {t("retail.bills.return")}
              </Button>
            )}
          </div>
        )}
      />
      {adding && (
        <PurchaseModal
          onClose={() => setAdding(null)}
          onDone={() => void adding()}
        />
      )}
      {returning && (
        <ReturnModal
          kind="purchase"
          id={returning.id}
          onClose={() => setReturning(null)}
          onDone={() => void returning.reload()}
        />
      )}
      {receiving && (
        <ReceiveModal
          purchaseId={receiving.id}
          onClose={() => setReceiving(null)}
          onDone={() => void receiving.reload()}
        />
      )}
    </>
  );
}
