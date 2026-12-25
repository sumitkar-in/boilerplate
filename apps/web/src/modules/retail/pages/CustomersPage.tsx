import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, ServerListPage, useAccess } from "@boilerplate/ui-common";
import { useBaseCurrency } from "../components/useBaseCurrency";
import { listCustomers, type Customer } from "../api/customers";
import { GroupsModal } from "../components/GroupsModal";
import { textColumn } from "../components/billColumns";
import { CustomerModalView } from "../components/CustomerModalView";

export function CustomersPage() {
  const { t } = useTranslation();
  const currency = useBaseCurrency();
  const { canConfigure } = useAccess();
  const [groups, setGroups] = useState(false);
  const [open, setOpen] = useState<Customer | null>(null);
  const columns = useMemo(
    () => [
      textColumn<Customer>("code", t("retail.customers.code"), (r) => r.code),
      textColumn<Customer>("name", t("retail.customers.name"), (r) => r.name),
      textColumn<Customer>(
        "phone",
        t("retail.customers.phone"),
        (r) => r.phone ?? "",
      ),
      textColumn<Customer>("type", t("retail.customers.type"), (r) =>
        t(`retail.customers.types.${r.profileType ?? "unset"}`),
      ),
    ],
    [t],
  );
  return (
    <>
      <ServerListPage<Customer>
        title={t("retail.customers.title")}
        emptyMessage={t("retail.customers.empty")}
        searchPlaceholder={t("retail.search")}
        loadFailed={t("retail.failed")}
        load={listCustomers}
        columns={columns}
        rowKey={(r) => r.id}
        toolbar={() =>
          canConfigure && (
            <Button variant="outline" onClick={() => setGroups(true)}>
              {t("retail.customers.groups")}
            </Button>
          )
        }
        actions={(r) => (
          <Button variant="ghost" onClick={() => setOpen(r)}>
            {t("retail.customers.view")}
          </Button>
        )}
      />
      {groups && <GroupsModal onClose={() => setGroups(false)} />}
      {open && (
        <CustomerModalView
          customer={open}
          currency={currency}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
