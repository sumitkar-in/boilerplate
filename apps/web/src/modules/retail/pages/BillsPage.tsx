import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, ServerListPage, useAccess } from "@boilerplate/ui-common";
import { PdfButton } from "../../../core/components/PdfButton";
import { listBills, type Bill } from "../api/retail";
import {
  moneyColumn,
  statusColumn,
  textColumn,
} from "../components/billColumns";
import { ReturnModal } from "../components/returns/ReturnModal";

export function BillsPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const [returning, setReturning] = useState<{
    bill: Bill;
    reload: () => unknown;
  } | null>(null);
  const columns = useMemo(
    () => [
      textColumn<Bill>("number", t("retail.number"), (r) => r.number),
      textColumn<Bill>("date", t("retail.date"), (r) => r.billDate),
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
      statusColumn<Bill>(t),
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
        load={listBills}
        columns={columns}
        rowKey={(r) => r.id}
        actions={(r, reload) => (
          <div className="flex gap-1">
            <PdfButton path={`/retail/bills/${r.id}/pdf`} variant="ghost" />
            {canConfigure &&
              r.status === "posted" &&
              BigInt(r.returnedMinor ?? "0") < BigInt(r.totalMinor) && (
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
