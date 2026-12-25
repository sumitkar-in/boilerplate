import { type RouteObject } from "react-router-dom";
import { AssetsHome } from "./components/AssetsHome";
import { AssetsLayout } from "./components/AssetsLayout";
import { AssetCategoriesPage } from "./pages/AssetCategoriesPage";
import { AssetLocationsPage } from "./pages/AssetLocationsPage";
import { AssetRegisterPage } from "./pages/AssetRegisterPage";
import { MyAssetsPage } from "./pages/MyAssetsPage";
import { DepreciationPage } from "./pages/DepreciationPage";

// Lazy-loaded by core/module-loader.ts, only once the tenant has "assets" enabled.
const routes: RouteObject[] = [
  {
    element: <AssetsLayout />,
    children: [
      { index: true, element: <AssetsHome /> },
      { path: "register", element: <AssetRegisterPage /> },
      { path: "mine", element: <MyAssetsPage /> },
      { path: "categories", element: <AssetCategoriesPage /> },
      { path: "locations", element: <AssetLocationsPage /> },
      { path: "depreciation", element: <DepreciationPage /> },
    ],
  },
];

export { moduleConfig } from "./module.config";

export default routes;
