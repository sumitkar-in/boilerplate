import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ModuleMenuBar, PageShell, useAccess } from "@boilerplate/ui-common";
import { SALES_DOCUMENT_KINDS } from "@boilerplate/contracts";

export function SalesLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { canConfigure } = useAccess();
  const item = (id: string) => ({ id, label: t(`sales.tabs.${id}`) });
  const groups = [
    {
      id: "documents",
      label: t("sales.tabs.documents"),
      items: SALES_DOCUMENT_KINDS.map(item),
    },
    {
      id: "recurring",
      label: t("sales.tabs.recurring"),
      items: [item("recurring")],
    },
    ...(canConfigure
      ? [
          {
            id: "settings",
            label: t("sales.tabs.settings"),
            items: [item("settings")],
          },
        ]
      : []),
  ];
  const active = [...SALES_DOCUMENT_KINDS, "recurring", "settings"].find((id) =>
    pathname.endsWith(`/${id}`),
  );
  return (
    <PageShell label={t("sales.title")}>
      <ModuleMenuBar
        ariaLabel={t("sales.title")}
        activeId={active ?? "quotation"}
        onSelect={(tab) => navigate(tab)}
        groups={groups}
      />
      <Outlet />
    </PageShell>
  );
}
