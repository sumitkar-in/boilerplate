import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ModuleMenuBar, PageShell } from "@boilerplate/ui-common";

const TABS = ["mine", "team", "roster", "reports", "shifts"] as const;

export function AttendanceLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const active = TABS.find((tab) => pathname.endsWith(`/${tab}`)) ?? TABS[0];
  return (
    <PageShell label={t("attendance.title")}>
      <ModuleMenuBar
        ariaLabel={t("attendance.title")}
        activeId={active}
        onSelect={(tab) => navigate(`/attendance/${tab}`)}
        groups={TABS.map((tab) => ({
          id: tab,
          label: t(`attendance.tabs.${tab}`),
          items: [{ id: tab, label: t(`attendance.tabs.${tab}`) }],
        }))}
      />
      <Outlet />
    </PageShell>
  );
}
