import type { RouteObject } from "react-router-dom";
import { DepartmentPage } from "../departments/pages/DepartmentPage";
import { EmployeePage } from "../employees/pages/EmployeePage";
import {
  BusinessUnitsPage,
  DesignationsPage,
  GradesPage,
  JobRolesPage,
} from "./pages/MasterPages";
import { TeamsPage } from "./pages/TeamsPage";
import { OrgChartPage } from "./pages/OrgChartPage";
import { HeadcountPage } from "./pages/HeadcountPage";
import { ExitsPage } from "./pages/ExitsPage";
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
      { path: "job-roles", element: <JobRolesPage /> },
      { path: "business-units", element: <BusinessUnitsPage /> },
      { path: "teams", element: <TeamsPage /> },
      { path: "org-chart", element: <OrgChartPage /> },
      { path: "headcount", element: <HeadcountPage /> },
      { path: "exits", element: <ExitsPage /> },
      { path: "rules", element: <RulesPage /> },
    ],
  },
];

export { moduleConfig } from "./module.config";

export default routes;
