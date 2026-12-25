import { Navigate, type RouteObject } from "react-router-dom";
import { StockOnHandPage } from "../inventory";
import { RetailLayout } from "./components/RetailLayout";
import { AdvancesPage } from "./pages/AdvancesPage";
import { BillsPage } from "./pages/BillsPage";
import { CounterPage } from "./pages/CounterPage";
import { CustomersPage } from "./pages/CustomersPage";
import { DayReportPage } from "./pages/DayReportPage";
import { GrnsPage } from "./pages/GrnsPage";
import { OnlineOrdersPage } from "./pages/OnlineOrdersPage";
import { InsightsPage } from "./pages/InsightsPage";
import { PosPage } from "./pages/PosPage";
import { PricesPage } from "./pages/PricesPage";
import { RegisterPage } from "./pages/RegisterPage";
import { SuppliersPage } from "./pages/SuppliersPage";
import { PurchasesPage } from "./pages/PurchasesPage";
import { PurchaseReturnsPage, SalesReturnsPage } from "./pages/ReturnsPage";
import { SettingsPage } from "./pages/SettingsPage";

// Lazy-loaded by core/module-loader.ts, only once the tenant has "retail" enabled.
const routes: RouteObject[] = [
  {
    element: <RetailLayout />,
    children: [
      { index: true, element: <Navigate to="counter" replace /> },
      { path: "counter", element: <CounterPage /> },
      { path: "pos", element: <PosPage /> },
      { path: "bills", element: <BillsPage /> },
      { path: "customers", element: <CustomersPage /> },
      { path: "prices", element: <PricesPage /> },
      { path: "advances", element: <AdvancesPage /> },
      { path: "online-orders", element: <OnlineOrdersPage /> },
      { path: "purchases", element: <PurchasesPage /> },
      { path: "grns", element: <GrnsPage /> },
      { path: "suppliers", element: <SuppliersPage /> },
      { path: "register", element: <RegisterPage /> },
      { path: "stock", element: <StockOnHandPage /> },
      { path: "sales-returns", element: <SalesReturnsPage /> },
      { path: "purchase-returns", element: <PurchaseReturnsPage /> },
      { path: "reports", element: <DayReportPage /> },
      { path: "insights", element: <InsightsPage /> },
      { path: "settings", element: <SettingsPage /> },
    ],
  },
];

export { moduleConfig } from "./module.config";

export default routes;
