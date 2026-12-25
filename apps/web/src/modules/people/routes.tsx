import type { RouteObject } from "react-router-dom";
import { DepartmentPage } from "../departments/pages/DepartmentPage";
import { EmployeePage } from "../employees/pages/EmployeePage";
import { DesignationsPage, GradesPage } from "./pages/MasterPages";
import { PeopleHome } from "./components/PeopleHome";
import { PeopleLayout } from "./components/PeopleLayout";
import { ProfileDetailPage } from "./pages/ProfileDetailPage";
import { MyProfilePage } from "./pages/MyProfilePage";
import { ProfilesPage } from "./pages/ProfilesPage";
import { RulesPage } from "./pages/RulesPage";

// Lazy-loaded by core/module-loader.ts, only once the tenant has "people" enabled.
const routes: RouteObject[] = [
  {
    element: <PeopleLayout />,
    children: [
      { index: true, element: <PeopleHome /> },
      { path: "me", element: <MyProfilePage /> },
      { path: "employees", element: <EmployeePage /> },
      { path: "departments", element: <DepartmentPage /> },
      { path: "profiles", element: <ProfilesPage /> },
      { path: "profiles/:employeeId", element: <ProfileDetailPage /> },
      { path: "designations", element: <DesignationsPage /> },
      { path: "grades", element: <GradesPage /> },
      { path: "rules", element: <RulesPage /> },
    ],
  },
];

export { moduleConfig } from "./module.config";

export default routes;
