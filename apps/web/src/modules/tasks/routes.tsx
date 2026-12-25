import type { RouteObject } from "react-router-dom";
import { TaskDetailPage } from "./pages/TaskDetailPage";
import { TasksPage } from "./pages/TasksPage";
import { TimesheetsPage } from "./pages/TimesheetsPage";
import { moduleConfig } from "./module.config";

const routes: RouteObject[] = [
  { index: true, element: <TasksPage /> },
  { path: "timesheets", element: <TimesheetsPage /> },
  { path: ":taskKey", element: <TaskDetailPage /> },
];

export { moduleConfig };
export default routes;
