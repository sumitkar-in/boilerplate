import type { TaskForm } from "@boilerplate/contracts";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { listProjectForms } from "../api/forms";
import { FormEditor } from "./FormEditor";
import { FormRow } from "./FormRow";

/** A project's forms. Shown only to those the server lets manage it. */
export function ProjectForms({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const [forms, setForms] = useState<TaskForm[] | null>(null);
  const load = useCallback(
    () =>
      listProjectForms(projectId).then(setForms, () => setForms(null)),
    [projectId],
  );
  useEffect(() => {
    void load();
  }, [load]);

  if (!forms) return null;
  return (
    <section className="card flex flex-col gap-3">
      <h2>{t("tasks.forms.title")}</h2>
      <p className="text-sm">{t("tasks.forms.help")}</p>
      <ul className="flex flex-col gap-2">
        {forms.map((form) => (
          <FormRow key={form.id} form={form} onChanged={() => void load()} />
        ))}
      </ul>
      <FormEditor projectId={projectId} onAdded={() => void load()} />
    </section>
  );
}
