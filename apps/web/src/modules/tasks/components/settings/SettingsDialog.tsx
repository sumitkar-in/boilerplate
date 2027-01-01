import { Modal, Select } from "@boilerplate/ui-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Workspace } from "../../hooks/useWorkspace";
import { useMayChange } from "../../hooks/useMayChange";
import { listFields, type TaskCustomField } from "../../api";
import { FieldsEditor } from "./FieldsEditor";
import { projectLabel } from "../format";
import { GroupingsEditor } from "./GroupingsEditor";
import { MembersEditor } from "./MembersEditor";
import { ProjectForm } from "./ProjectForm";
import { RecurrencesEditor } from "./RecurrencesEditor";
import { TemplatesEditor } from "./TemplatesEditor";
import { StatusesEditor } from "./StatusesEditor";
import { RulesEditor } from "./RulesEditor";

export function SettingsDialog({
  workspace,
  initialId,
  onClose,
}: {
  workspace: Workspace;
  initialId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const mayChange = useMayChange();
  const [id, setId] = useState(initialId);
  const [fields, setFields] = useState<TaskCustomField[] | null>(null);
  const project = workspace.projects.find((p) => p.id === id) ?? null;
  const all =
    fields ?? (project?.id === workspace.project?.id ? workspace.fields : null);

  const refreshFields = () => {
    void listFields().then(setFields);
    void workspace.reload();
  };

  return (
    <Modal isOpen onClose={onClose} title={t("tasks.project.settings")} maxWidth="640px">
      <Select
        label={t("tasks.project.name")}
        value={id}
        options={[
          { value: "", label: t("tasks.project.new") },
          ...workspace.projects.filter((p) => mayChange(p.id)).map((p) => ({
            value: p.id,
            label: p.archivedAt
              ? `${projectLabel(p)} (${t("tasks.project.archived")})`
              : projectLabel(p),
          })),
        ]}
        onChange={(event) => {
          setId(event.target.value);
          setFields(null);
          if (event.target.value) void listFields().then(setFields);
        }}
      />
      <ProjectForm
        key={project?.id ?? "new"}
        project={project}
        onSaved={(savedId) => {
          void workspace.reload().then(() => {
            if (savedId) {
              setId(savedId);
              workspace.selectProject(savedId);
            }
          });
        }}
        onDeleted={() => {
          setId("");
          void workspace.reload();
        }}
      />
      {project?.visibility === "private" && (
        <MembersEditor key={`members-${project.id}`} projectId={project.id} />
      )}
      {project && (
        <StatusesEditor key={`statuses-${project.id}`} projectId={project.id} />
      )}
      {project && (
        <GroupingsEditor key={`groups-${project.id}`} projectId={project.id} />
      )}
      <TemplatesEditor
        project={project}
        onCreated={(madeId) =>
          void workspace.reload().then(() => {
            if (madeId) {
              setId(madeId);
              workspace.selectProject(madeId);
            }
          })
        }
      />
      {project && (
        <RulesEditor key={`rules-${project.id}`} projectId={project.id} />
      )}
      {project && (
        <RecurrencesEditor key={`repeat-${project.id}`} projectId={project.id} />
      )}
      {project && (
        <FieldsEditor
          key={`fields-${project.id}`}
          projectId={project.id}
          fields={(all ?? []).filter((f) => f.projectId === project.id)}
          onChanged={refreshFields}
        />
      )}
    </Modal>
  );
}
