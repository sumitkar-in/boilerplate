import { Navigate, type RouteObject } from "react-router-dom";
import { AttendanceLayout } from "./components/AttendanceLayout";
import { DevicesPage } from "./pages/DevicesPage";
import { AuditPage } from "./pages/AuditPage";
import { MyAttendancePage } from "./pages/MyAttendancePage";
import { ReportsPage } from "./pages/ReportsPage";
import { RosterPage } from "./pages/RosterPage";
import { ShiftsPage } from "./pages/ShiftsPage";
import { TeamAttendancePage } from "./pages/TeamAttendancePage";

// Lazy-loaded by core/module-loader.ts, only once the tenant has "attendance" enabled.
const routes: RouteObject[] = [
  {
    element: <AttendanceLayout />,
    children: [
      { index: true, element: <Navigate to="mine" replace /> },
      { path: "mine", element: <MyAttendancePage /> },
      { path: "team", element: <TeamAttendancePage /> },
      { path: "roster", element: <RosterPage /> },
      { path: "reports", element: <ReportsPage /> },
      { path: "shifts", element: <ShiftsPage /> },
      { path: "audit", element: <AuditPage /> },
      { path: "devices", element: <DevicesPage /> },
    ],
  },
];

export { moduleConfig } from "./module.config";

export default routes;
