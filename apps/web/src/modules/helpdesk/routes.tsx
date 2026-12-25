import { Navigate, type RouteObject } from "react-router-dom";
import { AnnouncementAdmin } from "./components/AnnouncementAdmin";
import { AnnouncementList } from "./components/AnnouncementList";
import { HelpdeskLayout } from "./components/HelpdeskLayout";
import { TicketList } from "./components/TicketList";

// Lazy-loaded by core/module-loader.ts, only once the tenant has "helpdesk" enabled.
const routes: RouteObject[] = [
  {
    element: <HelpdeskLayout />,
    children: [
      { index: true, element: <Navigate to="mine" replace /> },
      { path: "mine", element: <TicketList desk="me/tickets" /> },
      { path: "announcements", element: <AnnouncementList /> },
      { path: "publish", element: <AnnouncementAdmin /> },
      { path: "queue", element: <TicketList desk="tickets" /> },
      { path: "grievances", element: <TicketList desk="grievances" /> },
    ],
  },
];

export { moduleConfig } from "./module.config";

export default routes;
