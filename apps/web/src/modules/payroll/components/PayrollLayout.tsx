import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ModuleMenuBar, PageShell, useAccess } from "@boilerplate/ui-common";
import { OWN_TABS, PAYROLL_TABS } from "../tabs";

export function PayrollLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isAdmin } = useAccess();
  const tabs = PAYROLL_TABS.filter((tab) => isAdmin || OWN_TABS.includes(tab));
  const segments = pathname.split("/");
  const active = tabs.find((tab) => segments.includes(tab)) ?? tabs[0];
  return (
    <PageShell label={t("payroll.title")}>
      <ModuleMenuBar
        ariaLabel={t("payroll.title")}
        activeId={active}
        onSelect={(tab) => navigate(`/payroll/${tab}`)}
        groups={tabs.map((tab) => ({
          id: tab,
          label: t(`payroll.tabs.${tab}`),
          items: [{ id: tab, label: t(`payroll.tabs.${tab}`) }],
        }))}
      />
      <Outlet />
    </PageShell>
  );
}
