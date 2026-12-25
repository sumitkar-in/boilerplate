import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ModuleMenuBar, PageShell, useAccess } from "@boilerplate/ui-common";
import { HR_ADMIN_TABS, HR_TABS } from "../tabs";

export function PeopleLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { canConfigure } = useAccess();
  const shown = HR_TABS.filter(
    (tab) => canConfigure || !HR_ADMIN_TABS.has(tab),
  );
  const active =
    HR_TABS.find((tab) => pathname.split("/")[2] === tab) ?? HR_TABS[0];
  return (
    <PageShell label={t("people.title")}>
      <ModuleMenuBar
        ariaLabel={t("people.title")}
        activeId={active}
        onSelect={(tab) => navigate(`/people/${tab}`)}
        groups={shown.map((tab) => ({
          id: tab,
          label: t(`people.tabs.${tab}`),
          items: [{ id: tab, label: t(`people.tabs.${tab}`) }],
        }))}
      />
      <Outlet />
    </PageShell>
  );
}
