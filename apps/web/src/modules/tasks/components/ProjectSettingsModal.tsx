import { ProjectSettingsDialog } from "@boilerplate/ui-common";
import type { TaskCustomField, TaskCustomFieldType, TaskProject } from "../api";

export function ProjectSettingsModal(props: {
  isOpen: boolean;
  projects: TaskProject[];
  form: { id: string; name: string; code: string; description: string };
  customFields: TaskCustomField[];
  fieldForm: { label: string; type: TaskCustomFieldType; options: string };
  onClose: () => void;
  onForm: (value: {
    id: string;
    name: string;
    code: string;
    description: string;
  }) => void;
  onFieldForm: (value: {
    label: string;
    type: TaskCustomFieldType;
    options: string;
  }) => void;
  onEdit: (project: TaskProject) => void;
  onSave: () => void;
  onSaveCustomField: () => void;
}) {
  return (
    <ProjectSettingsDialog
      isOpen={props.isOpen}
      projects={props.projects}
      form={props.form}
      customFields={props.customFields}
      fieldForm={props.fieldForm}
      onClose={props.onClose}
      onForm={props.onForm}
      onFieldForm={props.onFieldForm}
      onEdit={(project) => {
        const match = props.projects.find((p) => p.id === project.id);
        if (match) props.onEdit(match);
      }}
      onSave={props.onSave}
      onSaveCustomField={props.onSaveCustomField}
    />
  );
}
