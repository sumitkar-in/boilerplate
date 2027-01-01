import { TASK_INPUT_LIMITS } from "@boilerplate/contracts";
import { useBusy } from "../../hooks/useBusy";
import { useConfirm } from "../../hooks/useConfirm";
import { Button, Input } from "@boilerplate/ui-common";
import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  createProjectFromTemplate,
  createTaskFromTemplate,
  listTemplates,
  removeTemplate,
  saveProjectTemplate,
  type TaskProject,
  type TaskTemplate,
} from "../../api";
import { useAction } from "../../hooks/useAction";

/** Task and project templates: use them, or keep the project on screen as a new one. */
export function TemplatesEditor({
  project,
  onCreated,
}: {
  project: TaskProject | null;
  onCreated: (projectId?: string) => void;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const { ask, dialog } = useConfirm();
  const [rows, setRows] = useState<TaskTemplate[]>([]);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const reload = useCallback(async () => {
    await run(async () => setRows(await listTemplates()));
  }, [run]);

  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);

  const use = (template: TaskTemplate) =>
    void once(() =>
      run(async () => {
        if (template.kind === "task") {
          await createTaskFromTemplate(template.id, project!.id);
          onCreated();
        } else {
          const made = await createProjectFromTemplate(template.id, {
            name: name.trim(),
            code: code.trim().toUpperCase(),
          });
          onCreated(made.id);
        }
      }, t("tasks.saved")),
    );

  return (
    <section aria-label={t("tasks.templates.title")} className="flex flex-col gap-2">
      <h3>{t("tasks.templates.title")}</h3>
      {dialog}
      <div className="flex flex-wrap items-end gap-2">
        <Input
          label={t("tasks.templates.newName")}
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
        />
        <Input
          label={t("tasks.templates.newCode")}
          maxLength={TASK_INPUT_LIMITS.projectCode}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        {project && (
          <Button
            variant="outline"
            size="sm"
            disabled={busy || !name.trim()}
            onClick={() =>
              void once(() =>
                run(async () => {
                  await saveProjectTemplate(project.id, name.trim());
                  await reload();
                }, t("tasks.saved")),
              )
            }
          >
            {t("tasks.templates.saveProject")}
          </Button>
        )}
      </div>
      {rows.map((template) => (
        <div key={template.id} className="flex items-center gap-2 text-sm">
          <span className="flex-1">
            {t(`tasks.templates.kind.${template.kind}`)}: {template.name}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={
              busy ||
              (template.kind === "task"
                ? !project
                : !name.trim() || !code.trim())
            }
            onClick={() => use(template)}
          >
            {t("tasks.templates.use")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={t("tasks.delete")}
            onClick={() =>
              ask(t("tasks.confirm.template", { name: template.name }), () =>
                run(async () => {
                  await removeTemplate(template.id);
                  await reload();
                }),
              )
            }
          >
            <Trash2 size={13} aria-hidden="true" />
          </Button>
        </div>
      ))}
      <p className="text-xs opacity-70">{t("tasks.templates.hint")}</p>
    </section>
  );
}
