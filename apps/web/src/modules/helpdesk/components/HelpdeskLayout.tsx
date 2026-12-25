import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ModuleMenuBar, PageShell, useAsyncData } from "@boilerplate/ui-common";
import { helpdeskAccess } from "../api";
import { helpdeskTabs } from "../tabs";

export function HelpdeskLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { data } = useAsyncData(helpdeskAccess, t("helpdesk.failed"));
  const tabs = helpdeskTabs(data);
  const active = tabs.find((tab) => pathname.endsWith(`/${tab}`)) ?? "mine";
  return (
    <PageShell label={t("helpdesk.title")}>
      <ModuleMenuBar
        ariaLabel={t("helpdesk.title")}
        activeId={active}
        onSelect={(tab) => navigate(`/helpdesk/${tab}`)}
        groups={tabs.map((tab) => ({
          id: tab,
          label: t(`helpdesk.tabs.${tab}`),
          items: [{ id: tab, label: t(`helpdesk.tabs.${tab}`) }],
        }))}
      />
      <Outlet />
    </PageShell>
  );
}
