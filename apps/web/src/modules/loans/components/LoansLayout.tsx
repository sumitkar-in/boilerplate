import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ModuleMenuBar, PageShell } from "@boilerplate/ui-common";
import { LOAN_TABS } from "../tabs";

export function LoansLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const active =
    LOAN_TABS.find((tab) => pathname.includes(`/${tab}`)) ?? LOAN_TABS[0];
  return (
    <PageShell label={t("loans.title")}>
      <ModuleMenuBar
        ariaLabel={t("loans.title")}
        activeId={active}
        onSelect={(tab) => navigate(`/loans/${tab}`)}
        groups={LOAN_TABS.map((tab) => ({
          id: tab,
          label: t(`loans.tabs.${tab}`),
          items: [{ id: tab, label: t(`loans.tabs.${tab}`) }],
        }))}
      />
      <Outlet />
    </PageShell>
  );
}
