import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { Button } from "@boilerplate/ui-common";
import {
  listTemplates,
  removeTemplate,
  type Template,
} from "../api/onboarding";
import { ChecklistModal } from "../components/ChecklistModal";
import { PagedTable } from "../components/PagedTable";
import { useAct } from "../components/useAct";

export function ChecklistsPage() {
  const { t } = useTranslation();
  const act = useAct();
  const [editing, setEditing] = useState<Template | "new" | null>(null);
  const [version, setVersion] = useState(0);
  return (
    <>
      <PagedTable<Template>
        key={version}
        load={listTemplates}
        columns={(reload) => [
          {
            key: "name",
            title: t("onboarding.fields.name"),
            value: (r) => r.name,
          },
          {
            key: "steps",
            title: t("onboarding.steps"),
            value: (r) => String(r.tasks.length),
          },
          {
            key: "actions",
            title: "",
            render: (r) => (
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>
                  {t("onboarding.edit")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void act(() => removeTemplate(r.id)).then(reload)
                  }
                >
                  {t("onboarding.remove")}
                </Button>
              </div>
            ),
          },
        ]}
        toolbar={() => (
          <Button variant="primary" size="sm" onClick={() => setEditing("new")}>
            <Plus size={14} aria-hidden="true" />
            {t("onboarding.newChecklist")}
          </Button>
        )}
      />
      {editing && (
        <ChecklistModal
          template={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onDone={() => setVersion((v) => v + 1)}
        />
      )}
    </>
  );
}
