import { Navigate, type RouteObject } from "react-router-dom";
import { LeaveLayout } from "./components/LeaveLayout";
import { ApprovalsPage } from "./pages/ApprovalsPage";
import { CalendarPage } from "./pages/CalendarPage";
import { ReportsPage } from "./pages/ReportsPage";
import { MyLeavePage } from "./pages/MyLeavePage";
import { SetupPage } from "./pages/SetupPage";

// Lazy-loaded by core/module-loader.ts, only once the tenant has "leave" enabled.
const routes: RouteObject[] = [
  {
    element: <LeaveLayout />,
    children: [
      { index: true, element: <Navigate to="mine" replace /> },
      { path: "mine", element: <MyLeavePage /> },
      { path: "approvals", element: <ApprovalsPage /> },
      { path: "calendar", element: <CalendarPage /> },
      { path: "reports", element: <ReportsPage /> },
      { path: "setup", element: <SetupPage /> },
    ],
  },
];

export { moduleConfig } from "./module.config";

export default routes;
