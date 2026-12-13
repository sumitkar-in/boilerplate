import { Navigate, type RouteObject } from "react-router-dom";
import { InventoryLayout } from "./components/InventoryLayout";
import { masterRoutes } from "./masterRoutes";
import { stockRoutes } from "./stockRoutes";

// Lazy-loaded by core/module-loader.ts, only once the tenant has "inventory" enabled.
const routes: RouteObject[] = [
  {
    element: <InventoryLayout />,
    children: [
      { index: true, element: <Navigate to="items" replace /> },
      ...masterRoutes,
      ...stockRoutes,
    ],
  },
];

export { moduleConfig } from "./module.config";

export default routes;
