import { Navigate, type RouteObject } from "react-router-dom";
import { HrmsLayout } from "./components/HrmsLayout";
import { ProfileDetailPage } from "./pages/ProfileDetailPage";
import { ProfilesPage } from "./pages/ProfilesPage";
import { RulesPage } from "./pages/RulesPage";

// Lazy-loaded by core/module-loader.ts, only once the tenant has "hrms" enabled.
const routes: RouteObject[] = [
  {
    element: <HrmsLayout />,
    children: [
      { index: true, element: <Navigate to="profiles" replace /> },
      { path: "profiles", element: <ProfilesPage /> },
      { path: "profiles/:employeeId", element: <ProfileDetailPage /> },
      { path: "rules", element: <RulesPage /> },
    ],
  },
];

export { moduleConfig } from "./module.config";

export default routes;
