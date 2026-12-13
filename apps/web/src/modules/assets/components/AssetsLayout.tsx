import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ModuleMenuBar, PageShell } from "@boilerplate/ui-common";
import { ASSET_TABS } from "../tabs";

export function AssetsLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const active =
    ASSET_TABS.find((tab) => pathname.endsWith(`/${tab}`)) ?? ASSET_TABS[0];
  return (
    <PageShell label={t("assets.title")}>
      <ModuleMenuBar
        ariaLabel={t("assets.title")}
        activeId={active}
        onSelect={(tab) => navigate(tab)}
        groups={ASSET_TABS.map((tab) => ({
          id: tab,
          label: t(`assets.tabs.${tab}`),
          items: [{ id: tab, label: t(`assets.tabs.${tab}`) }],
        }))}
      />
      <Outlet />
    </PageShell>
  );
}
