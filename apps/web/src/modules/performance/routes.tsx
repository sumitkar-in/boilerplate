import { Navigate, type RouteObject } from "react-router-dom";
import { PerformanceLayout } from "./components/PerformanceLayout";
import { AllGoalsPage } from "./pages/AllGoalsPage";
import { MyGoalsPage } from "./pages/MyGoalsPage";
import { CyclesPage } from "./pages/CyclesPage";
import { MyReviewsPage } from "./pages/MyReviewsPage";

// Lazy-loaded by core/module-loader.ts, only once the tenant has "performance" enabled.
const routes: RouteObject[] = [
  {
    element: <PerformanceLayout />,
    children: [
      { index: true, element: <Navigate to="goals" replace /> },
      { path: "goals", element: <MyGoalsPage key="mine" view="mine" /> },
      { path: "team", element: <MyGoalsPage key="team" view="team" /> },
      { path: "all", element: <AllGoalsPage /> },
      { path: "reviews", element: <MyReviewsPage /> },
      { path: "cycles", element: <CyclesPage /> },
    ],
  },
];

export { moduleConfig } from "./module.config";

export default routes;
