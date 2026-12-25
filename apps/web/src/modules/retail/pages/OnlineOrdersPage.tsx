import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  Button,
  Input,
  Select,
  ServerListPage,
  useAccess,
  useToast,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import {
  billStoreOrder,
  ignoreStoreOrder,
  listStoreOrders,
  ORDER_STATUSES,
  type StoreOrder,
} from "../api/stores";
import { textColumn } from "../components/billColumns";
import { ShopsPanel } from "../components/stores/ShopsPanel";

/** Orders from the online shops, each billed by a person once it is paid. */
export function OnlineOrdersPage() {
  const { t } = useTranslation();
  const { canWrite, canConfigure } = useAccess();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [status, setStatus] = useState("");
  const [billDate, setBillDate] = useState(
    new Date().toLocaleDateString("en-CA"),
  );
  const load = useCallback(
    (q: ServerTableQuery) => listStoreOrders(q, status),
    [status],
  );
  const columns = useMemo(() => {
    const column = textColumn<StoreOrder>;
    return [
      column("number", t("retail.number"), (r) => r.number),
      column("orderedOn", t("retail.date"), (r) => r.orderedOn),
      column("store", t("retail.stores.shop"), (r) => r.store),
      column("total", t("retail.total"), (r) => `${r.currency} ${r.total}`),
      column("status", t("retail.stores.status"), (r) =>
        t(`retail.stores.statuses.${r.status}`),
      ),
      column("problem", t("retail.stores.problem"), (r) => r.problem ?? ""),
    ];
  }, [t]);

  const act = async (run: () => Promise<unknown>, reload: () => unknown) => {
    try {
      await run();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("retail.failed"), "error");
    }
    // Also after a refusal: the reason is now on the order.
    await reload();
  };
  return (
    <>
      {canConfigure && <ShopsPanel />}
      <ServerListPage<StoreOrder>
        title={t("retail.tabs.online-orders")}
        emptyMessage={t("retail.stores.noOrders")}
        searchPlaceholder={t("retail.search")}
        loadFailed={t("retail.failed")}
        key={status}
        load={load}
        columns={columns}
        rowKey={(r) => r.id}
        toolbar={() => (
          <>
            <Input
              label={t("retail.stores.billDate")}
              type="date"
              value={billDate}
              onChange={(e) => setBillDate(e.target.value)}
            />
            <Select
              aria-label={t("retail.stores.status")}
              value={status}
              options={[
                { value: "", label: t("retail.stores.allStatuses") },
                ...ORDER_STATUSES.map((s) => ({
                  value: s,
                  label: t(`retail.stores.statuses.${s}`),
                })),
              ]}
              onChange={(e) => setStatus(e.target.value)}
            />
          </>
        )}
        actions={(r, reload) =>
          r.billId ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => navigate("../bills")}
            >
              {t("retail.tabs.bills")}
            </Button>
          ) : canWrite && ["ready", "ignored"].includes(r.status) ? (
            <>
              <Button
                size="sm"
                variant="primary"
                onClick={() =>
                  void act(() => billStoreOrder(r.id, billDate), reload)
                }
              >
                {t("retail.stores.raiseBill")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void act(() => ignoreStoreOrder(r.id), reload)}
              >
                {t("retail.stores.ignore")}
              </Button>
            </>
          ) : null
        }
      />
    </>
  );
}
