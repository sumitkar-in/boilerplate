import type { RouteObject } from "react-router-dom";
import { InventorySettingsPage } from "./pages/InventorySettingsPage";
import { ItemHistoryPage } from "./pages/ItemHistoryPage";
import { LotsPage } from "./pages/LotsPage";
import { NearExpiryPage } from "./pages/NearExpiryPage";
import { StockCountsPage } from "./pages/StockCountsPage";
import { StockDocumentsPage } from "./pages/StockDocumentsPage";
import { StockReportsPage } from "./pages/StockReportsPage";
import { StockTransfersPage } from "./pages/StockTransfersPage";
import { StockOnHandPage } from "./pages/StockOnHandPage";
import { WarehousesPage } from "./pages/WarehousesPage";

export const stockRoutes: RouteObject[] = [
  { path: "warehouses", element: <WarehousesPage /> },
  { path: "lots", element: <LotsPage /> },
  { path: "item-history", element: <ItemHistoryPage /> },
  { path: "stock-on-hand", element: <StockOnHandPage /> },
  { path: "stock-documents", element: <StockDocumentsPage /> },
  { path: "stock-counts", element: <StockCountsPage /> },
  { path: "stock-transfers", element: <StockTransfersPage /> },
  { path: "near-expiry", element: <NearExpiryPage /> },
  { path: "reports", element: <StockReportsPage /> },
  { path: "settings", element: <InventorySettingsPage /> },
];
