import { Navigate, type RouteObject } from "react-router-dom";
import { SalesLayout } from "./components/SalesLayout";
import { DocumentsPage } from "./pages/DocumentsPage";
import { RecurringPage } from "./pages/RecurringPage";
import { SettingsPage } from "./pages/SettingsPage";

// Lazy-loaded by core/module-loader.ts, only once the tenant has "sales" enabled.
const routes: RouteObject[] = [
  {
    element: <SalesLayout />,
    children: [
      { index: true, element: <Navigate to="quotation" replace /> },
      { path: "recurring", element: <RecurringPage /> },
      { path: "settings", element: <SettingsPage /> },
      { path: ":kind", element: <DocumentsPage /> },
    ],
  },
];

export { moduleConfig } from "./module.config";

export default routes;
