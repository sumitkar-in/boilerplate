import { FormPage } from "./pages/FormPage";
import { RequestsPage } from "./pages/RequestsPage";
import { ExportsPage } from "./pages/ExportsPage";
import { WorkloadPage } from "./pages/WorkloadPage";
import { PortfoliosPage } from "./pages/PortfoliosPage";
import type { RouteObject } from "react-router-dom";
import { TaskDetailPage } from "./pages/TaskDetailPage";
import { TasksPage } from "./pages/TasksPage";
import { SearchPage } from "./pages/SearchPage";
import { ReportsPage } from "./pages/ReportsPage";
import { TimesheetsPage } from "./pages/TimesheetsPage";
import { moduleConfig } from "./module.config";

const routes: RouteObject[] = [
  { index: true, element: <TasksPage /> },
  { path: "timesheets", element: <TimesheetsPage /> },
  { path: "reports", element: <ReportsPage /> },
  { path: "portfolios", element: <PortfoliosPage /> },
  { path: "workload", element: <WorkloadPage /> },
  { path: "exports", element: <ExportsPage /> },
  { path: "requests", element: <RequestsPage /> },
  { path: "forms/:formId", element: <FormPage /> },
  { path: "search", element: <SearchPage /> },
  { path: ":taskKey", element: <TaskDetailPage /> },
];

export { moduleConfig };
export default routes;
