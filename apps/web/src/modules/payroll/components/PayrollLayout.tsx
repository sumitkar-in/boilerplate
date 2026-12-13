import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ModuleMenuBar, PageShell } from "@boilerplate/ui-common";
import { PAYROLL_TABS } from "../tabs";

export function PayrollLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const active =
    PAYROLL_TABS.find((tab) => pathname.includes(`/${tab}`)) ?? PAYROLL_TABS[0];
  return (
    <PageShell label={t("payroll.title")}>
      <ModuleMenuBar
        ariaLabel={t("payroll.title")}
        activeId={active}
        onSelect={(tab) => navigate(`/payroll/${tab}`)}
        groups={PAYROLL_TABS.map((tab) => ({
          id: tab,
          label: t(`payroll.tabs.${tab}`),
          items: [{ id: tab, label: t(`payroll.tabs.${tab}`) }],
        }))}
      />
      <Outlet />
    </PageShell>
  );
}
