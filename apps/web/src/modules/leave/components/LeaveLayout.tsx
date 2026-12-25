import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  ModuleMenuBar,
  PageShell,
  useAccess,
} from "@boilerplate/ui-common";

const TABS = ["mine", "approvals", "calendar", "reports", "setup"] as const;
const ADMIN_TABS = new Set<string>(["reports", "setup"]);

export function LeaveLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { canConfigure } = useAccess();
  const shown = TABS.filter((tab) => !ADMIN_TABS.has(tab) || canConfigure);
  const active = TABS.find((tab) => pathname.endsWith(`/${tab}`)) ?? TABS[0];
  return (
    <PageShell label={t("leave.title")}>
      <ModuleMenuBar
        ariaLabel={t("leave.title")}
        activeId={active}
        onSelect={(tab) => navigate(`/leave/${tab}`)}
        groups={shown.map((tab) => ({
          id: tab,
          label: t(`leave.tabs.${tab}`),
          items: [{ id: tab, label: t(`leave.tabs.${tab}`) }],
        }))}
      />
      <Outlet />
    </PageShell>
  );
}
