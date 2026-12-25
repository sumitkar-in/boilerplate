import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, ServerListPage, useAccess } from "@boilerplate/ui-common";
import { useBaseCurrency } from "../components/useBaseCurrency";
import {
  allDues,
  listSuppliers,
  type Due,
  type Supplier,
} from "../api/suppliers";
import { textColumn } from "../components/billColumns";
import { CustomerHistory } from "../components/CustomerHistory";
import { dueColumns } from "../components/dueColumns";
import { ReminderSettings } from "../components/ReminderSettings";
import { SupplierModalView } from "../components/SupplierModalView";

export function SuppliersPage() {
  const { t } = useTranslation();
  const currency = useBaseCurrency();
  const { canConfigure } = useAccess();
  const [open, setOpen] = useState<Supplier | null>(null);
  const columns = useMemo(
    () => [
      textColumn<Supplier>("code", t("retail.customers.code"), (r) => r.code),
      textColumn<Supplier>("name", t("retail.suppliers.name"), (r) => r.name),
      textColumn<Supplier>(
        "phone",
        t("retail.customers.phone"),
        (r) => r.phone ?? "",
      ),
    ],
    [t],
  );
  const dues = useMemo(() => dueColumns(t), [t]);
  return (
    <>
      <ServerListPage<Supplier>
        title={t("retail.suppliers.title")}
        emptyMessage={t("retail.suppliers.empty")}
        searchPlaceholder={t("retail.search")}
        loadFailed={t("retail.failed")}
        load={listSuppliers}
        columns={columns}
        rowKey={(r) => r.id}
        actions={(r) => (
          <Button variant="ghost" onClick={() => setOpen(r)}>
            {t("retail.customers.view")}
          </Button>
        )}
      />
      <div className="flex flex-col gap-3 p-4">
        <CustomerHistory<Due>
          title={t("retail.suppliers.dues")}
          load={allDues}
          columns={dues}
          rowKey={(r) => r.id}
        />
        {canConfigure && <ReminderSettings />}
      </div>
      {open && (
        <SupplierModalView
          supplier={open}
          currency={currency}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
