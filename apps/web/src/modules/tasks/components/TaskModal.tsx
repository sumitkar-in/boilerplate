import { TaskFormModal, type TaskFormData } from "@boilerplate/ui-common";
import type { Employee } from "../../employees/api";
import {
  type TaskCustomField,
  type TaskInput,
  type TaskPriority,
  type TaskProject,
  type TaskSprint,
  type TaskStatus,
  type TaskType,
} from "../api";
import { PRIORITIES, STATUSES, toDatetimeLocal, TYPES } from "./taskOptions";

export function TaskModal(props: {
  isOpen: boolean;
  form: TaskInput;
  projects: TaskProject[];
  sprints: TaskSprint[];
  employees: Employee[];
  customFields: TaskCustomField[];
  isSubmitting: boolean;
  onClose: () => void;
  onForm: (value: TaskInput) => void;
  onSave: () => void;
}) {
  const projectCustomFields = props.customFields
    .filter((field) => field.projectId === props.form.projectId)
    .map((field) => ({
      id: field.id,
      fieldKey: field.fieldKey,
      label: field.label,
    }));

  return (
    <TaskFormModal
      isOpen={props.isOpen}
      form={props.form}
      projectOptions={props.projects.map((p) => ({
        value: p.id,
        label: `${p.name} (${p.code})`,
      }))}
      sprintOptions={props.sprints
        .filter((s) => s.projectId === props.form.projectId)
        .map((s) => ({ value: s.id, label: s.name }))}
      typeOptions={TYPES.map((item) => ({
        value: item.key,
        label: item.label,
      }))}
      statusOptions={STATUSES.map((item) => ({
        value: item.key,
        label: item.label,
      }))}
      priorityOptions={PRIORITIES.map((item) => ({
        value: item.key,
        label: item.label,
      }))}
      memberOptions={props.employees.map((e) => ({
        id: e.id,
        label: e.name,
        meta: e.email,
      }))}
      customFields={projectCustomFields}
      dueDateValue={toDatetimeLocal(props.form.dueDate)}
      isSubmitting={props.isSubmitting}
      onClose={props.onClose}
      onFormChange={(next: TaskFormData) =>
        props.onForm({
          ...props.form,
          ...next,
          description: next.description ?? undefined,
          type: (next.type ?? props.form.type) as TaskType,
          status: (next.status ?? props.form.status) as TaskStatus,
          priority: (next.priority ?? props.form.priority) as TaskPriority,
        })
      }
      onSave={props.onSave}
    />
  );
}
