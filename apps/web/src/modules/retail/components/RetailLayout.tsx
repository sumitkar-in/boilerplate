import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ModuleMenuBar, PageShell, useAccess } from "@boilerplate/ui-common";
import { OutboxPanel } from "../offline/OutboxPanel";
import { RETAIL_TABS } from "../tabs";

/** The module's menu. Settings are for admins; everything else is for whoever works the counter. */
export function RetailLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { canConfigure } = useAccess();
  const tabs = RETAIL_TABS.filter((tab) => tab !== "settings" || canConfigure);
  const active = tabs.find((tab) => pathname.endsWith(`/${tab}`)) ?? tabs[0];

  const groups = [
    {
      id: "sales",
      label: t("retail.groups.sales"),
      items: (
        [
          "counter",
          "register",
          "pos",
          "bills",
          "customers",
          "prices",
          "advances",
          "online-orders",
          "sales-returns",
        ] as const
      ).map((tab) => ({
        id: tab,
        label: t(`retail.tabs.${tab}`),
      })),
    },
    {
      id: "stock",
      label: t("retail.groups.purchases"),
      items: (
        ["suppliers", "purchases", "grns", "stock", "purchase-returns"] as const
      ).map((tab) => ({
        id: tab,
        label: t(`retail.tabs.${tab}`),
      })),
    },
    {
      id: "reports",
      label: t("retail.tabs.reports"),
      items: (["reports", "insights"] as const).map((tab) => ({
        id: tab,
        label: t(`retail.tabs.${tab}`),
      })),
    },
    ...(canConfigure
      ? [
          {
            id: "settings",
            label: t("retail.tabs.settings"),
            items: [{ id: "settings", label: t("retail.tabs.settings") }],
          },
        ]
      : []),
  ];

  return (
    <PageShell label={t("retail.title")}>
      <ModuleMenuBar
        ariaLabel={t("retail.title")}
        activeId={active}
        onSelect={(tab) => navigate(tab)}
        groups={groups}
      />
      <OutboxPanel />
      <Outlet />
    </PageShell>
  );
}
