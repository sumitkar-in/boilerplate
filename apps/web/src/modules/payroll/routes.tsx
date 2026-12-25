import { type RouteObject } from "react-router-dom";
import { PayrollHome } from "./components/PayrollHome";
import { DeclarationsPage } from "./pages/DeclarationsPage";
import { BonusPage } from "./pages/BonusPage";
import { WeeklyPayPage } from "./pages/WeeklyPayPage";
import { CommissionPage } from "./pages/CommissionPage";
import { ClaimsPage } from "./pages/ClaimsPage";
import { MyClaimsPage } from "./pages/MyClaimsPage";
import { MyPayPage } from "./pages/MyPayPage";
import { PerquisitesPage } from "./pages/PerquisitesPage";
import { ReturnsPage } from "./pages/ReturnsPage";
import { MyTaxPage } from "./pages/MyTaxPage";
import { PayrollLayout } from "./components/PayrollLayout";
import { AdjustmentsPage } from "./pages/AdjustmentsPage";
import { ComponentsPage } from "./pages/ComponentsPage";
import { PayPage } from "./pages/PayPage";
import { RunDetailPage } from "./pages/RunDetailPage";
import { RunsPage } from "./pages/RunsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { StructuresPage } from "./pages/StructuresPage";

// Lazy-loaded by core/module-loader.ts, only once the tenant has "payroll" enabled.
const routes: RouteObject[] = [
  {
    element: <PayrollLayout />,
    children: [
      { index: true, element: <PayrollHome /> },
      { path: "my-pay", element: <MyPayPage /> },
      { path: "my-tax", element: <MyTaxPage /> },
      { path: "my-claims", element: <MyClaimsPage /> },
      { path: "claims", element: <ClaimsPage /> },
      { path: "bonus", element: <BonusPage /> },
      { path: "commission", element: <CommissionPage /> },
      { path: "weekly", element: <WeeklyPayPage /> },
      { path: "declarations", element: <DeclarationsPage /> },
      { path: "returns", element: <ReturnsPage /> },
      { path: "perquisites", element: <PerquisitesPage /> },
      { path: "runs", element: <RunsPage /> },
      { path: "runs/:id", element: <RunDetailPage /> },
      { path: "pay", element: <PayPage /> },
      { path: "components", element: <ComponentsPage /> },
      { path: "structures", element: <StructuresPage /> },
      { path: "adjustments", element: <AdjustmentsPage /> },
      { path: "settings", element: <SettingsPage /> },
    ],
  },
];

export { moduleConfig } from "./module.config";

export default routes;
