import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ModuleMenuBar, PageShell } from "@boilerplate/ui-common";
import { HR_TABS } from "../tabs";

export function PeopleLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const active =
    HR_TABS.find((tab) => pathname.includes(`/${tab}`)) ?? HR_TABS[0];
  return (
    <PageShell label={t("people.title")}>
      <ModuleMenuBar
        ariaLabel={t("people.title")}
        activeId={active}
        onSelect={(tab) => navigate(`/people/${tab}`)}
        groups={HR_TABS.map((tab) => ({
          id: tab,
          label: t(`people.tabs.${tab}`),
          items: [{ id: tab, label: t(`people.tabs.${tab}`) }],
        }))}
      />
      <Outlet />
    </PageShell>
  );
}
