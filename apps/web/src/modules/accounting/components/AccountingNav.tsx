import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ModuleMenuBar, PageShell } from "@boilerplate/ui-common";

const GROUPS = [
  {
    id: "masters",
    tabs: [
      "chart",
      "parties",
      "bank-accounts",
      "cost-centres",
      "branches",
      "voucher-types",
    ],
  },
  { id: "transactions", tabs: ["documents", "vouchers", "reconciliation"] },
  { id: "parties", tabs: ["bills", "settlements", "ageing"] },
  {
    id: "reports",
    tabs: [
      "day-book",
      "ledger",
      "cash-book",
      "bank-book",
      "trial-balance",
      "profit-loss",
      "balance-sheet",
      "cash-flow",
      "by-branch",
      "gst-returns",
      "withholding",
      "einvoices",
    ],
  },
  { id: "setup", tabs: ["tax", "periods", "settings"] },
] as const;

const ALL_TABS = GROUPS.flatMap((g) => g.tabs);

/** Classic dropdown menu bar for the Accounting module; the active item follows the URL. */
export function AccountingLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const activeTab =
    ALL_TABS.find((tab) => pathname.endsWith(`/${tab}`)) ?? "chart";

  return (
    <PageShell label={t("accounting.title")}>
      <ModuleMenuBar
        ariaLabel={t("accounting.title")}
        activeId={activeTab}
        onSelect={(tab) => navigate(tab)}
        groups={GROUPS.map((g) => ({
          id: g.id,
          label: t(`accounting.tabGroups.${g.id}`),
          items: g.tabs.map((tab) => ({
            id: tab,
            label: t(`accounting.tabs.${tab}`),
          })),
        }))}
      />
      <Outlet />
    </PageShell>
  );
}
