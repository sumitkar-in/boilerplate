import { Navigate, type RouteObject } from "react-router-dom";
import { AttendanceLayout } from "./components/AttendanceLayout";
import { ShiftsPage } from "./pages/ShiftsPage";

// Lazy-loaded by core/module-loader.ts, only once the tenant has "attendance" enabled.
const routes: RouteObject[] = [
  {
    element: <AttendanceLayout />,
    children: [
      { index: true, element: <Navigate to="shifts" replace /> },
      { path: "shifts", element: <ShiftsPage /> },
    ],
  },
];

export { moduleConfig } from "./module.config";

export default routes;
