import { Navigate, type RouteObject } from "react-router-dom";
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
      { index: true, element: <Navigate to="runs" replace /> },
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
