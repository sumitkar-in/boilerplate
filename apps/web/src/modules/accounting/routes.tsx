import { ApprovalCentrePage } from "./pages/ApprovalCentrePage";
import { BranchReportsPage } from "./pages/BranchReportsPage";
import { Navigate, type RouteObject } from "react-router-dom";
import { AccountingLayout } from "./components/AccountingNav";
import { AccountGroupsPage } from "./pages/AccountGroupsPage";
import { VoucherListPage } from "./pages/VoucherListPage";
import { RegisterPage } from "./pages/RegisterPage";
import { PartyBalancesPage } from "./pages/PartyBalancesPage";
import { OpenBillsPage } from "./pages/OpenBillsPage";
import { ChartPage } from "./pages/ChartPage";
import { DocumentsPage } from "./pages/DocumentsPage";
import { VoucherEntryPage } from "./pages/VoucherEntryPage";
import { VoucherDraftsPage } from "./pages/VoucherDraftsPage";
import { AgeingPage } from "./pages/AgeingPage";
import { PaymentBatchesPage } from "./pages/PaymentBatchesPage";
import { DashboardPage } from "./pages/DashboardPage";
import { EntriesPage } from "./pages/EntriesPage";
import { RecurringPage } from "./pages/RecurringPage";
import { PettyCashPage } from "./pages/PettyCashPage";
import { BudgetsPage } from "./pages/BudgetsPage";
import { ReportsPage } from "./pages/ReportsPage";
import { Gstr2bPage } from "./pages/Gstr2bPage";
import { MsmeDuesPage } from "./pages/MsmeDuesPage";
import { ItcPage } from "./pages/ItcPage";
import { AdvancesPage } from "./pages/AdvancesPage";
import { IntegrationPage } from "./pages/IntegrationPage";
import { AuditPage } from "./pages/AuditPage";
import { TdsReturnsPage } from "./pages/TdsReturnsPage";
import { GstOverviewPage } from "./pages/GstOverviewPage";
import { BillsPage } from "./pages/BillsPage";
import { ForeignPage } from "./pages/ForeignPage";
import { PartiesPage } from "./pages/PartiesPage";
import { SettlementsPage } from "./pages/SettlementsPage";
import { DayBookPage } from "./pages/DayBookPage";
import { RatiosPage } from "./pages/RatiosPage";
import { LedgerReportPage } from "./pages/LedgerReportPage";
import { BankAccountsPage } from "./pages/BankAccountsPage";
import { ReconciliationPage } from "./pages/ReconciliationPage";
import { CostCentresPage } from "./pages/CostCentresPage";
import { BranchesPage } from "./pages/BranchesPage";
import { CompaniesPage } from "./pages/CompaniesPage";
import { TrialBalancePage } from "./pages/TrialBalancePage";
import { ProfitLossPage } from "./pages/ProfitLossPage";
import { BalanceSheetPage } from "./pages/BalanceSheetPage";
import { CashFlowPage } from "./pages/CashFlowPage";
import { PeriodsPage } from "./pages/PeriodsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { TaxPage } from "./pages/TaxPage";
import { EinvoicesPage } from "./pages/EinvoicesPage";
import { WithholdingPage } from "./pages/WithholdingPage";
import { GstReturnsPage } from "./pages/GstReturnsPage";
import { VoucherTypesPage } from "./pages/VoucherTypesPage";

// Lazy-loaded by core/module-loader.ts, only once the tenant has "accounting" enabled.
// One tab per area; vouchers, reports and banking join as their tasks land.
const routes: RouteObject[] = [
  {
    element: <AccountingLayout />,
    children: [
      { index: true, element: <Navigate to="dashboard" replace /> },
      { path: "dashboard", element: <DashboardPage /> },
      { path: "chart", element: <ChartPage /> },
      { path: "voucher-list", element: <VoucherListPage /> },
      {
        path: "sales-register",
        element: <RegisterPage key="sales" side="sales" />,
      },
      {
        path: "purchase-register",
        element: <RegisterPage key="purchase" side="purchase" />,
      },
      {
        path: "credit-notes",
        element: <RegisterPage key="credit" side="sales" notesOnly />,
      },
      {
        path: "debit-notes",
        element: <RegisterPage key="debit" side="purchase" notesOnly />,
      },
      {
        path: "receivables",
        element: <PartyBalancesPage key="receivable" side="receivable" />,
      },
      {
        path: "payables",
        element: <PartyBalancesPage key="payable" side="payable" />,
      },
      {
        path: "receivable-invoices",
        element: <OpenBillsPage key="receivable" side="receivable" />,
      },
      {
        path: "payable-invoices",
        element: <OpenBillsPage key="payable" side="payable" />,
      },
      { path: "account-groups", element: <AccountGroupsPage /> },
      { path: "documents", element: <DocumentsPage /> },
      { path: "recurring", element: <RecurringPage /> },
      { path: "petty-cash", element: <PettyCashPage /> },
      { path: "budgets", element: <BudgetsPage /> },
      { path: "reports", element: <ReportsPage /> },
      {
        path: "expenses",
        element: <EntriesPage key="expense" kind="expense" />,
      },
      { path: "income", element: <EntriesPage key="income" kind="income" /> },
      { path: "vouchers", element: <VoucherEntryPage /> },
      { path: "drafts", element: <VoucherDraftsPage /> },
      { path: "approvals", element: <ApprovalCentrePage /> },
      { path: "parties", element: <PartiesPage /> },
      { path: "bills", element: <BillsPage /> },
      { path: "payment-batches", element: <PaymentBatchesPage /> },
      { path: "foreign", element: <ForeignPage /> },
      { path: "settlements", element: <SettlementsPage /> },
      { path: "advances", element: <AdvancesPage /> },
      { path: "ageing", element: <AgeingPage /> },
      { path: "voucher-types", element: <VoucherTypesPage /> },
      { path: "tax", element: <TaxPage /> },
      { path: "einvoices", element: <EinvoicesPage /> },
      { path: "withholding", element: <WithholdingPage /> },
      { path: "gst-returns", element: <GstReturnsPage /> },
      { path: "gstr-2b", element: <Gstr2bPage /> },
      { path: "itc", element: <ItcPage /> },
      { path: "msme", element: <MsmeDuesPage /> },
      { path: "integration", element: <IntegrationPage /> },
      { path: "audit", element: <AuditPage /> },
      { path: "tds-returns", element: <TdsReturnsPage /> },
      { path: "gst", element: <GstOverviewPage /> },
      { path: "periods", element: <PeriodsPage /> },
      { path: "settings", element: <SettingsPage /> },
      { path: "day-book", element: <DayBookPage /> },
      { path: "ratios", element: <RatiosPage /> },
      { path: "ledger", element: <LedgerReportPage key="ledger" /> },
      {
        path: "cash-book",
        element: <LedgerReportPage key="cash" book="cash" />,
      },
      {
        path: "bank-book",
        element: <LedgerReportPage key="bank" book="bank" />,
      },
      { path: "trial-balance", element: <TrialBalancePage /> },
      { path: "profit-loss", element: <ProfitLossPage /> },
      { path: "balance-sheet", element: <BalanceSheetPage /> },
      { path: "cash-flow", element: <CashFlowPage /> },
      { path: "by-branch", element: <BranchReportsPage /> },
      { path: "bank-accounts", element: <BankAccountsPage /> },
      { path: "reconciliation", element: <ReconciliationPage /> },
      { path: "branches", element: <BranchesPage /> },
      { path: "companies", element: <CompaniesPage /> },
      { path: "cost-centres", element: <CostCentresPage /> },
    ],
  },
];

export { moduleConfig } from "./module.config";

export default routes;
