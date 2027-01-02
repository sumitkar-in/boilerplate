import { useBusy } from "../../hooks/useBusy";
import {
  TASK_INPUT_LIMITS,
  TASK_PROJECT_VISIBILITIES,
} from "@boilerplate/contracts";
import {
  Button,
  ConfirmDialog,
  Input,
  Select,
  Textarea,
} from "@boilerplate/ui-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  deleteProject,
  saveProject,
  setProjectArchived,
  type TaskProject,
} from "../../api";
import { useAction } from "../../hooks/useAction";

export function ProjectForm({
  project,
  onSaved,
  onDeleted,
}: {
  project: TaskProject | null;
  onSaved: (id?: string) => void;
  onDeleted: () => void;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const [confirming, setConfirming] = useState(false);
  const [draft, setDraft] = useState({
    name: project?.name ?? "",
    code: project?.code ?? "",
    description: project?.description ?? "",
    visibility: project?.visibility ?? ("open" as const),
    folder: project?.folder ?? "",
  });
  const change = (patch: Partial<typeof draft>) =>
    setDraft((d) => ({ ...d, ...patch }));

  return (
    <div className="flex flex-col gap-2">
      <Input
        label={t("tasks.project.name")}
        maxLength={TASK_INPUT_LIMITS.projectName}
        value={draft.name}
        onChange={(e) => change({ name: e.target.value })}
      />
      <Input
        label={t("tasks.project.code")}
        maxLength={TASK_INPUT_LIMITS.projectCode}
        value={draft.code}
        onChange={(e) => change({ code: e.target.value.toUpperCase() })}
      />
      <Input
        label={t("tasks.project.folder")}
        value={draft.folder}
        maxLength={TASK_INPUT_LIMITS.projectFolder}
        onChange={(e) => change({ folder: e.target.value })}
      />
      <Textarea
        label={t("tasks.fields.description")}
        maxLength={TASK_INPUT_LIMITS.projectDescription}
        value={draft.description}
        rows={2}
        onChange={(e) => change({ description: e.target.value })}
      />
      <Select
        label={t("tasks.access.visibility")}
        value={draft.visibility}
        options={TASK_PROJECT_VISIBILITIES.map((value) => ({
          value,
          label: t(`tasks.access.${value}`),
        }))}
        onChange={(e) =>
          change({ visibility: e.target.value as TaskProject["visibility"] })
        }
      />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          disabled={busy || !draft.name.trim() || !draft.code.trim()}
          onClick={() =>
            void once(() =>
              run(async () => {
                const saved = await saveProject(project?.id ?? null, draft);
                onSaved(saved.id);
              }, t("tasks.saved")),
            )
          }
        >
          {t("tasks.save")}
        </Button>
        {project && (
          <>
            <Button
              variant="outline"
              onClick={() =>
                void run(() =>
                  setProjectArchived(project.id, !project.archivedAt),
                ).then(() => onSaved())
              }
            >
              {t(project.archivedAt ? "tasks.project.restore" : "tasks.project.archive")}
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(true)}>
              {t("tasks.delete")}
            </Button>
          </>
        )}
      </div>
      <ConfirmDialog
        isOpen={confirming}
        title={t("tasks.project.deleteTitle")}
        message={t("tasks.project.deleteMessage", { name: project?.name })}
        confirmLabel={t("tasks.delete")}
        cancelLabel={t("tasks.cancel")}
        danger
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          void run(() => deleteProject(project!.id)).then((ok) => {
            setConfirming(false);
            if (ok) onDeleted();
          })
        }
      />
    </div>
  );
}
