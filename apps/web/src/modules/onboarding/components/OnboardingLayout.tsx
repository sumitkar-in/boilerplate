import { useTranslation } from "react-i18next";
import {
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { ModuleMenuBar, PageShell, useAccess } from "@boilerplate/ui-common";

const TABS = [
  "mine",
  "journeys",
  "checklists",
  "letters",
  "policies",
  "reviews",
] as const;

export function OnboardingLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { canConfigure } = useAccess();
  const shown = TABS.filter((tab) => tab === "mine" || canConfigure);
  const active =
    TABS.find((tab) => pathname.includes(`/onboarding/${tab}`)) ?? TABS[0];
  if (!shown.includes(active)) return <Navigate to="/onboarding/mine" replace />;
  return (
    <PageShell label={t("onboarding.title")}>
      <ModuleMenuBar
        ariaLabel={t("onboarding.title")}
        activeId={active}
        onSelect={(tab) => navigate(`/onboarding/${tab}`)}
        groups={shown.map((tab) => ({
          id: tab,
          label: t(`onboarding.tabs.${tab}`),
          items: [{ id: tab, label: t(`onboarding.tabs.${tab}`) }],
        }))}
      />
      <Outlet />
    </PageShell>
  );
}
