import { Navigate, type RouteObject } from "react-router-dom";
import { LoansLayout } from "./components/LoansLayout";
import { AccountDetailPage } from "./pages/AccountDetailPage";
import { AccountsPage } from "./pages/AccountsPage";
import { ProductsPage } from "./pages/ProductsPage";

// Lazy-loaded by core/module-loader.ts, only once the tenant has "loans" enabled.
const routes: RouteObject[] = [
  {
    element: <LoansLayout />,
    children: [
      { index: true, element: <Navigate to="accounts" replace /> },
      { path: "accounts", element: <AccountsPage /> },
      { path: "accounts/:id", element: <AccountDetailPage /> },
      { path: "products", element: <ProductsPage /> },
    ],
  },
];

export { moduleConfig } from "./module.config";

export default routes;
