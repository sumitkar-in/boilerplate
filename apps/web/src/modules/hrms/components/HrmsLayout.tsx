import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ModuleMenuBar, PageShell } from "@boilerplate/ui-common";
import { HR_TABS } from "../tabs";

export function HrmsLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const active =
    HR_TABS.find((tab) => pathname.includes(`/${tab}`)) ?? HR_TABS[0];
  return (
    <PageShell label={t("hrms.title")}>
      <ModuleMenuBar
        ariaLabel={t("hrms.title")}
        activeId={active}
        onSelect={(tab) => navigate(`/hrms/${tab}`)}
        groups={HR_TABS.map((tab) => ({
          id: tab,
          label: t(`hrms.tabs.${tab}`),
          items: [{ id: tab, label: t(`hrms.tabs.${tab}`) }],
        }))}
      />
      <Outlet />
    </PageShell>
  );
}
