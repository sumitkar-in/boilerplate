import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { PageMotion as UiPageMotion } from "@boilerplate/ui-common";

/** The panels of this app that fade in with a page: the class names are the app's, so they live here, not in the UI kit. */
const SURFACE_SELECTOR = [
  ".page-header",
  ".card",
  ".boilerplate-view-container",
  ".dashboard-panel",
  ".metric-card",
  ".tenant-settings-panel",
  ".admin-tenant-card",
  ".notes-keep-controls",
  ".notes-section",
  ".tasks-header",
  ".tasks-filters",
  ".tasks-board",
  ".tasks-sprints-page__form",
  ".tasks-sprint-card",
  ".calendar-picker-card",
  ".calendar-events-panel",
  ".knowledge-chat",
  ".knowledge-panel",
].join(", ");

export function PageMotion({ children }: { children: ReactNode }) {
  // The path only: filters, tabs and searches live in the query string, and fading the page out drops keyboard focus.
  const { pathname } = useLocation();
  return (
    <UiPageMotion
      routeKey={pathname}
      surfaceSelector={SURFACE_SELECTOR}
    >
      {children}
    </UiPageMotion>
  );
}
