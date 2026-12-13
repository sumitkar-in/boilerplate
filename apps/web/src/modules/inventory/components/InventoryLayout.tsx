import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ModuleMenuBar, PageShell } from "@boilerplate/ui-common";
import { MASTER_TABS, STOCK_TABS } from "../tabs";

const CATALOG_TABS = [
  ...MASTER_TABS,
  "warehouses",
  "lots",
  "item-history",
] as const;
const OPERATIONS_TABS = [
  "stock-on-hand",
  "stock-documents",
  "stock-counts",
  "stock-transfers",
] as const;
const REPORT_TABS = ["near-expiry", "reports"] as const;
const TABS = [...MASTER_TABS, ...STOCK_TABS];

/** Compact dropdown menu bar for Inventory. */
export function InventoryLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const active = TABS.find((tab) => pathname.endsWith(`/${tab}`)) ?? TABS[0];

  return (
    <PageShell label={t("inventory.title")}>
      <ModuleMenuBar
        ariaLabel={t("inventory.title")}
        activeId={active}
        onSelect={(tab) => navigate(tab)}
        groups={[
          {
            id: "catalog",
            label: "Catalog",
            items: CATALOG_TABS.map((tab) => ({
              id: tab,
              label: t(`inventory.tabs.${tab}`),
            })),
          },
          {
            id: "stock",
            label: "Stock",
            items: OPERATIONS_TABS.map((tab) => ({
              id: tab,
              label: t(`inventory.tabs.${tab}`),
            })),
          },
          {
            id: "reports",
            label: t("inventory.tabs.near-expiry"),
            items: REPORT_TABS.map((tab) => ({
              id: tab,
              label: t(`inventory.tabs.${tab}`),
            })),
          },
          {
            id: "settings",
            label: t("inventory.tabs.settings"),
            items: [{ id: "settings", label: t("inventory.tabs.settings") }],
          },
        ]}
      />
      <Outlet />
    </PageShell>
  );
}
