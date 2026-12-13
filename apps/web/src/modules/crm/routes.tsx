import { Navigate, type RouteObject } from "react-router-dom";
import { CrmLayout } from "./components/CrmNav";
import { AccountsPage } from "./pages/AccountsPage";
import { ContactsPage } from "./pages/ContactsPage";
import { DealsPage } from "./pages/DealsPage";
import { LeadsPage } from "./pages/LeadsPage";
import { SetupPage } from "./pages/SetupPage";
import { PipelinePage } from "./pages/PipelinePage";

// Lazy-loaded by core/module-loader.ts, only once the tenant has "crm" enabled.
const routes: RouteObject[] = [
  {
    element: <CrmLayout />,
    children: [
      { index: true, element: <Navigate to="pipeline" replace /> },
      { path: "pipeline", element: <PipelinePage /> },
      { path: "deals", element: <DealsPage /> },
      { path: "leads", element: <LeadsPage /> },
      { path: "accounts", element: <AccountsPage /> },
      { path: "contacts", element: <ContactsPage /> },
      { path: "setup", element: <SetupPage /> },
    ],
  },
];

export { moduleConfig } from "./module.config";

export default routes;
