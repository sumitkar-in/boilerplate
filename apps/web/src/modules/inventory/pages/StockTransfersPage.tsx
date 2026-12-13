import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { Button, useAccess, useAsyncData } from "@boilerplate/ui-common";
import { PdfButton } from "../../../core/components/PdfButton";
import { warehouses } from "../api/masters";
import { listTransfers, type Transfer } from "../api/stock";
import { GrnModal } from "../components/GrnModal";
import { StockListPage } from "../components/StockListPage";
import { TransferModal } from "../components/TransferModal";
import { textColumn } from "../components/masterColumns";

export function StockTransfersPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { data: houses } = useAsyncData(
    warehouses.all,
    t("inventory.loadFailed"),
  );
  const [sending, setSending] = useState<(() => unknown) | null>(null);
  const [receiving, setReceiving] = useState<{
    id: string;
    reload: () => unknown;
  } | null>(null);
  const columns = useMemo(() => {
    const name = new Map((houses ?? []).map((w) => [w.id, w.name]));
    return [
      textColumn<Transfer>(
        "number",
        t("inventory.documents.number"),
        (r) => r.number,
      ),
      textColumn<Transfer>(
        "date",
        t("inventory.documents.date"),
        (r) => r.dispatchDate,
      ),
      textColumn<Transfer>(
        "from",
        t("inventory.transfers.from"),
        (r) => name.get(r.fromWarehouseId) ?? "",
      ),
      textColumn<Transfer>(
        "to",
        t("inventory.transfers.to"),
        (r) => name.get(r.toWarehouseId) ?? "",
      ),
      textColumn<Transfer>("status", t("inventory.status"), (r) =>
        t(`inventory.transfers.statuses.${r.status}`),
      ),
    ];
  }, [houses, t]);

  return (
    <>
      <StockListPage<Transfer>
        i18n="inventory.transfers"
        load={listTransfers}
        columns={columns}
        rowKey={(r) => r.id}
        toolbar={(reload) =>
          canConfigure ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setSending(() => reload)}
            >
              <Plus size={14} aria-hidden="true" />
              {t("inventory.transfers.new")}
            </Button>
          ) : undefined
        }
        actions={(r, reload) => (
          <div className="flex gap-1">
            <PdfButton
              path={`/inventory/transfers/${r.id}/pdf`}
              variant="ghost"
            />
            {canConfigure && r.status !== "received" && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setReceiving({ id: r.id, reload })}
              >
                {t("inventory.transfers.receive")}
              </Button>
            )}
          </div>
        )}
      />
      {sending && (
        <TransferModal
          onClose={() => setSending(null)}
          onDone={() => void sending()}
        />
      )}
      {receiving && (
        <GrnModal
          transferId={receiving.id}
          onClose={() => setReceiving(null)}
          onDone={() => void receiving.reload()}
        />
      )}
    </>
  );
}
