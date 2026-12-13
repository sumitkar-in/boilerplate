import React from 'react';
import { Settings2 } from 'lucide-react';
import { Button } from '../Button';
import { Input, PillsInput, SearchableSelect, Textarea } from '../FormControls';
import { Modal } from '../Modal';
import { MultiSelectList } from '../MultiSelectList';

export interface TaskFormData {
  title: string;
  description?: string | null;
  projectId: string;
  sprintId?: string | null;
  type?: string;
  status?: string;
  priority?: string;
  assigneeIds?: string[];
  primaryAssigneeId?: string | null;
  watcherIds?: string[];
  labels?: string[];
  dueDate?: string | null;
  customFields?: Record<string, string>;
}

export interface TaskFormModalProps {
  isOpen: boolean;
  title?: string;
  form: TaskFormData;
  projectOptions: Array<{ value: string; label: string }>;
  sprintOptions: Array<{ value: string; label: string }>;
  typeOptions: Array<{ value: string; label: string }>;
  statusOptions: Array<{ value: string; label: string }>;
  priorityOptions: Array<{ value: string; label: string }>;
  memberOptions: Array<{ id: string; label: string; meta?: string }>;
  customFields?: Array<{ id: string; fieldKey: string; label: string }>;
  dueDateValue: string;
  isSubmitting?: boolean;
  onClose: () => void;
  onFormChange: (next: TaskFormData) => void;
  onSave: () => void;
}

export const TaskFormModal: React.FC<TaskFormModalProps> = ({
  isOpen,
  title = 'Create task',
  form,
  projectOptions,
  sprintOptions,
  typeOptions,
  statusOptions,
  priorityOptions,
  memberOptions,
  customFields = [],
  dueDateValue,
  isSubmitting = false,
  onClose,
  onFormChange,
  onSave,
}) => {
  const selectOptions = memberOptions.map((m) => ({ value: m.id, label: m.label }));

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      maxWidth="720px"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={onSave}
            disabled={isSubmitting || !form.title.trim()}
          >
            {isSubmitting ? 'Saving...' : 'Save task'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 [&_.ui-field]:mb-0 [&_.ui-pills-input__container]:min-h-[38px] [&_.ui-pills-input__container]:py-1 [&_.ui-pills-input__input]:min-h-[26px] [&_.ui-pills-input__input]:py-0">
        <Input
          label="Summary"
          value={form.title}
          onChange={(e) => onFormChange({ ...form, title: e.target.value })}
          required
        />
        <Textarea
          label="Description"
          value={form.description ?? ''}
          rows={2}
          onChange={(e) => onFormChange({ ...form, description: e.target.value })}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          <SearchableSelect
            label="Project"
            value={form.projectId}
            options={projectOptions}
            onValueChange={(projectId) => onFormChange({ ...form, projectId })}
          />
          <SearchableSelect
            label="Sprint"
            value={form.sprintId ?? ''}
            options={[{ value: '', label: 'Backlog' }, ...sprintOptions]}
            onValueChange={(v) => onFormChange({ ...form, sprintId: v || null })}
          />
          <SearchableSelect
            label="Type"
            value={form.type ?? 'task'}
            options={typeOptions}
            onValueChange={(type) => onFormChange({ ...form, type })}
          />
          <SearchableSelect
            label="Status"
            value={form.status ?? 'todo'}
            options={statusOptions}
            onValueChange={(status) => onFormChange({ ...form, status })}
          />
          <SearchableSelect
            label="Priority"
            value={form.priority ?? 'medium'}
            options={priorityOptions}
            onValueChange={(priority) => onFormChange({ ...form, priority })}
          />
          <Input
            label="Due date"
            type="datetime-local"
            value={dueDateValue}
            onChange={(e) => onFormChange({ ...form, dueDate: e.target.value || null })}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <SearchableSelect
            label="Primary assignee"
            value={form.primaryAssigneeId ?? ''}
            options={[{ value: '', label: 'Unassigned' }, ...selectOptions]}
            onValueChange={(v) => onFormChange({ ...form, primaryAssigneeId: v || null })}
          />
          <PillsInput
            label="Labels"
            value={form.labels ?? []}
            onChange={(labels: string[]) => onFormChange({ ...form, labels })}
            placeholder="frontend, blocked, Q3"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <MultiSelectList
            title="Assignees"
            options={memberOptions}
            selected={form.assigneeIds ?? []}
            onChange={(ids) =>
              onFormChange({
                ...form,
                assigneeIds: ids,
                primaryAssigneeId: form.primaryAssigneeId ?? ids[0] ?? null,
              })
            }
          />
          <MultiSelectList
            title="Watchers"
            options={memberOptions}
            selected={form.watcherIds ?? []}
            onChange={(watcherIds) => onFormChange({ ...form, watcherIds })}
          />
        </div>
        {customFields.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-h)]">
              <Settings2 size={16} aria-hidden="true" /> Custom fields
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {customFields.map((field) => (
                <Input
                  key={field.id}
                  label={field.label}
                  value={form.customFields?.[field.fieldKey] ?? ''}
                  onChange={(e) =>
                    onFormChange({
                      ...form,
                      customFields: {
                        ...(form.customFields ?? {}),
                        [field.fieldKey]: e.target.value,
                      },
                    })
                  }
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
