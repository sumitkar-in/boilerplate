import type { RouteObject } from "react-router-dom";
import { CategoriesPage } from "./pages/CategoriesPage";
import { ItemsPage } from "./pages/ItemsPage";
import { UnitsPage } from "./pages/UnitsPage";

export const masterRoutes: RouteObject[] = [
  { path: "items", element: <ItemsPage /> },
  { path: "item-categories", element: <CategoriesPage /> },
  { path: "units", element: <UnitsPage /> },
];
