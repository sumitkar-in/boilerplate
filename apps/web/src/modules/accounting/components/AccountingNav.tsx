import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ModuleMenuBar, PageShell } from "@boilerplate/ui-common";

// The sections of the functional spec (docs/modules/accounting-pages-plan.md). Only pages that exist are listed.
const GROUPS = [
  {
    id: "accounting",
    tabs: [
      "dashboard",
      "chart",
      "account-groups",
      "ledger",
      "vouchers",
      "voucher-list",
      "drafts",
      "approvals",
      "day-book",
      "trial-balance",
    ],
  },
  { id: "salesPurchases", tabs: ["documents", "expenses", "income", "recurring", "sales-register", "purchase-register", "credit-notes", "debit-notes", "einvoices"] },
  {
    id: "receivables",
    tabs: ["receivables", "payables", "receivable-invoices", "payable-invoices", "payment-batches", "parties", "bills", "settlements", "advances", "ageing", "msme", "foreign"],
  },
  {
    id: "banking",
    tabs: ["bank-accounts", "cash-book", "bank-book", "reconciliation", "petty-cash"],
  },
  { id: "taxation", tabs: ["gst", "tax", "gst-returns", "gstr-2b", "itc", "withholding", "tds-returns"] },
  { id: "management", tabs: ["cost-centres", "budgets"] },
  {
    id: "reports",
    tabs: ["reports", "profit-loss", "balance-sheet", "cash-flow", "by-branch"],
  },
  {
    id: "administration",
    tabs: ["periods", "voucher-types", "branches", "companies", "settings", "integration", "audit"],
  },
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
