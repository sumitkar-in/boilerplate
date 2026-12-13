import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ModuleMenuBar, PageShell } from "@boilerplate/ui-common";

const TABS = [
  "pipeline",
  "deals",
  "leads",
  "accounts",
  "contacts",
  "setup",
] as const;

/** Classic dropdown menu bar for the CRM module; the active item follows the URL. */
export function CrmLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const active = TABS.find((tab) => pathname.endsWith(`/${tab}`)) ?? "pipeline";

  return (
    <PageShell label={t("crm.title", { defaultValue: "CRM" })}>
      <ModuleMenuBar
        ariaLabel={t("crm.title", { defaultValue: "CRM" })}
        activeId={active}
        onSelect={(tab) => navigate(tab)}
        groups={[
          {
            id: "sales",
            label: "Sales",
            items: (["pipeline", "deals", "leads"] as const).map((tab) => ({
              id: tab,
              label: t(`crm.tabs.${tab}`),
            })),
          },
          {
            id: "directory",
            label: "Directory",
            items: (["accounts", "contacts"] as const).map((tab) => ({
              id: tab,
              label: t(`crm.tabs.${tab}`),
            })),
          },
          {
            id: "setup",
            label: t("crm.tabs.setup"),
            items: [{ id: "setup", label: t("crm.tabs.setup") }],
          },
        ]}
      />
      <Outlet />
    </PageShell>
  );
}
