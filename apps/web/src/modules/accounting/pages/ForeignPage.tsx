import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Button,
  useAccess,
} from "@boilerplate/ui-common";
import { listFxBills, type FxBill } from "../api/fx";
import { ForeignInvoiceDialog } from "../components/fx/ForeignInvoiceDialog";
import { ForeignSettleDialog } from "../components/fx/ForeignSettleDialog";
import { RevaluationDialog } from "../components/fx/RevaluationDialog";
import { foreignColumns } from "../components/fx/columns";
import { usePagedList } from "../components/receivables/usePagedList";

const NO_FILTERS = {};

/** Invoices in other currencies, with what is left of each in both currencies. */
export function ForeignPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const [adding, setAdding] = useState(false);
  const [revaluing, setRevaluing] = useState(false);
  const [paying, setPaying] = useState<FxBill | null>(null);
  const { table, data, loading, reload } = usePagedList(
    listFxBills,
    NO_FILTERS,
    t("accounting.loadFailed"),
  );

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.tabs.foreign")}
    >
      {canConfigure && (
        <div className="flex max-md:flex-wrap gap-2 px-4 py-2">
          <Button variant="primary" onClick={() => setAdding(true)}>
            {t("accounting.fx.newInvoice")}
          </Button>
          <Button variant="outline" onClick={() => setRevaluing(true)}>
            {t("accounting.fx.revalue")}
          </Button>
        </div>
      )}
      <div className="ui-page-body">
        <AdvancedDataTable<FxBill>
          data={data?.rows ?? []}
          columns={foreignColumns(t, canConfigure ? setPaying : undefined)}
          rowKey={(r) => r.billId}
          isLoading={loading}
          emptyMessage={t("accounting.fx.empty")}
          enableToolbar={false}
          pagination={{
            page: table.page,
            pageSize: table.pageSize,
            total: data?.total ?? 0,
            onPageChange: table.setPage,
            onPageSizeChange: table.setPageSize,
          }}
        />
      </div>
      {adding && (
        <ForeignInvoiceDialog
          onClose={() => setAdding(false)}
          onDone={() => void reload()}
        />
      )}
      {revaluing && (
        <RevaluationDialog onClose={() => setRevaluing(false)} />
      )}
      {paying && (
        <ForeignSettleDialog
          bill={paying}
          onClose={() => setPaying(null)}
          onDone={() => void reload()}
        />
      )}
    </section>
  );
}
