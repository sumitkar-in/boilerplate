import { useTranslation } from "react-i18next";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ModuleMenuBar, PageShell, useAccess } from "@boilerplate/ui-common";

const TABS = ["goals", "team", "reviews", "all", "cycles"] as const;
const HR_TABS: ReadonlySet<string> = new Set(["all", "cycles"]);

export function PerformanceLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { canConfigure } = useAccess();
  const shown = TABS.filter((tab) => canConfigure || !HR_TABS.has(tab));
  const active =
    TABS.find((tab) => pathname.includes(`/performance/${tab}`)) ?? TABS[0];
  if (!shown.includes(active))
    return <Navigate to="/performance/goals" replace />;
  return (
    <PageShell label={t("performance.title")}>
      <ModuleMenuBar
        ariaLabel={t("performance.title")}
        activeId={active}
        onSelect={(tab) => navigate(`/performance/${tab}`)}
        groups={shown.map((tab) => ({
          id: tab,
          label: t(`performance.tabs.${tab}`),
          items: [{ id: tab, label: t(`performance.tabs.${tab}`) }],
        }))}
      />
      <Outlet />
    </PageShell>
  );
}
