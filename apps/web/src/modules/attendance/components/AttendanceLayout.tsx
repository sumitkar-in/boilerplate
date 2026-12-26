import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ModuleMenuBar, PageShell, useAccess } from "@boilerplate/ui-common";

const TABS = [
  "mine",
  "team",
  "roster",
  "reports",
  "shifts",
  "devices",
  "audit",
] as const;

export function AttendanceLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { canConfigure } = useAccess();
  const tabs = TABS.filter(
    (tab) => canConfigure || (tab !== "audit" && tab !== "devices"),
  );
  const active = tabs.find((tab) => pathname.endsWith(`/${tab}`)) ?? tabs[0];
  return (
    <PageShell label={t("attendance.title")}>
      <ModuleMenuBar
        ariaLabel={t("attendance.title")}
        activeId={active}
        onSelect={(tab) => navigate(`/attendance/${tab}`)}
        groups={tabs.map((tab) => ({
          id: tab,
          label: t(`attendance.tabs.${tab}`),
          items: [{ id: tab, label: t(`attendance.tabs.${tab}`) }],
        }))}
      />
      <Outlet />
    </PageShell>
  );
}
