import React from 'react';
import { Settings2 } from 'lucide-react';
import { Button } from '../Button';
import { Input, Select, Textarea } from '../FormControls';
import { Modal } from '../Modal';

export interface ProjectSummaryItem {
  id: string;
  name: string;
  code: string;
  description?: string | null;
}

export interface ProjectCustomFieldItem {
  id: string;
  projectId: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select';
}

export interface ProjectSettingsDialogProps {
  isOpen: boolean;
  projects: ProjectSummaryItem[];
  form: { id: string; name: string; code: string; description: string };
  customFields: ProjectCustomFieldItem[];
  fieldForm: { label: string; type: 'text' | 'number' | 'date' | 'select'; options: string };
  onClose: () => void;
  onForm: (value: { id: string; name: string; code: string; description: string }) => void;
  onFieldForm: (value: { label: string; type: 'text' | 'number' | 'date' | 'select'; options: string }) => void;
  onEdit: (project: ProjectSummaryItem) => void;
  onSave: () => void;
  onSaveCustomField: () => void;
}

export const ProjectSettingsDialog: React.FC<ProjectSettingsDialogProps> = ({
  isOpen,
  projects,
  form,
  customFields,
  fieldForm,
  onClose,
  onForm,
  onFieldForm,
  onEdit,
  onSave,
  onSaveCustomField,
}) => {
  const projectCustomFields = customFields.filter((field) => field.projectId === form.id);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Task projects"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Close</Button>
          <Button variant="primary" onClick={onSave}>{form.id ? 'Update project' : 'Add project'}</Button>
        </>
      }
    >
      <div className="task-project-settings">
        <div className="task-project-settings__form">
          <Input label="Project name" value={form.name} onChange={(e) => onForm({ ...form, name: e.target.value })} placeholder="Website Services" />
          <Input label="Project code" value={form.code} onChange={(e) => onForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="WS" />
          <Textarea label="Description" value={form.description} rows={3} onChange={(e) => onForm({ ...form, description: e.target.value })} />
        </div>
        <div className="task-project-list">
          {projects.map((project) => (
            <button key={project.id} type="button" onClick={() => onEdit(project)}>
              <strong>{project.name}</strong>
              <span>{project.code}</span>
              <small>{project.description || 'No description'}</small>
            </button>
          ))}
          {projects.length === 0 && <p>No projects yet. Add one to start creating tasks.</p>}
        </div>
        {form.id && (
          <div className="task-custom-fields">
            <h3><Settings2 size={16} aria-hidden="true" /> Custom fields for {form.name || 'this project'}</h3>
            {projectCustomFields.map((field) => (
              <p key={field.id}>{field.label} <small>({field.type})</small></p>
            ))}
            <div className="task-modal-row">
              <Input label="New field" value={fieldForm.label} onChange={(e) => onFieldForm({ ...fieldForm, label: e.target.value })} />
              <Select
                label="Type"
                value={fieldForm.type}
                options={[
                  { value: 'text', label: 'Text' },
                  { value: 'number', label: 'Number' },
                  { value: 'date', label: 'Date' },
                  { value: 'select', label: 'Select' },
                ]}
                onChange={(e) => onFieldForm({ ...fieldForm, type: e.target.value as 'text' | 'number' | 'date' | 'select' })}
              />
              <Input label="Options" value={fieldForm.options} onChange={(e) => onFieldForm({ ...fieldForm, options: e.target.value })} placeholder="Comma-separated" />
              <Button variant="ghost" onClick={onSaveCustomField}>Add</Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
