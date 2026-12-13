import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  Button,
  CalendarEventFormModal,
  ChartConfigModal,
  ChartGridPanel,
  ColumnManagerModal,
  CustomFieldCreator,
  DynamicRecordTable,
  EditableCell,
  ResourceTableShell,
  StatusPill,
  TableSchemaModal,
  TaskFormModal,
  type CalendarEventFormValue,
  type DynamicRecordField,
  type TaskFormData,
} from '../index';

const meta: Meta = { title: 'Modules/Extracted Primitives' };
export default meta;
type Story = StoryObj;

const CalendarEventModalDemo: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<CalendarEventFormValue>({
    title: 'Sprint Planning',
    description: 'Q1 backlog grooming and estimation',
    startsAt: '2026-12-15T10:00',
    endsAt: '2026-12-15T11:00',
    timezone: 'UTC',
    location: 'Room A / Zoom',
    allDay: false,
    rrule: '',
  });
  return (
    <div className="p-4">
      <Button variant="primary" onClick={() => setOpen(true)}>
        Open Calendar Event Modal
      </Button>
      <CalendarEventFormModal
        isOpen={open}
        form={form}
        onChange={setForm}
        onClose={() => setOpen(false)}
        onSubmit={() => setOpen(false)}
      />
    </div>
  );
};

export const CalendarEventModal: Story = {
  render: () => <CalendarEventModalDemo />,
};

const TableSchemaModalDemo: React.FC = () => {
  const [open, setOpen] = useState(false);
  return (
    <div className="p-4">
      <Button variant="primary" onClick={() => setOpen(true)}>
        Open Table Schema Modal
      </Button>
      <TableSchemaModal
        isOpen={open}
        onClose={() => setOpen(false)}
        onSave={async () => {
          setOpen(false);
        }}
      />
    </div>
  );
};

export const SchemaBuilderModal: Story = {
  render: () => <TableSchemaModalDemo />,
};

const SAMPLE_FIELDS: DynamicRecordField[] = [
  { key: 'code', label: 'Code', type: 'text' },
  { key: 'amount', label: 'Amount', type: 'number' },
  { key: 'verified', label: 'Verified', type: 'boolean' },
  { key: 'createdAt', label: 'Created', type: 'date' },
];

const SAMPLE_ROWS = [
  { id: '1', code: 'INV-001', amount: 4200, verified: true, createdAt: '2026-12-01' },
  { id: '2', code: 'INV-002', amount: 1850, verified: false, createdAt: '2026-12-05' },
];

export const DynamicTable: Story = {
  render: () => (
    <div className="p-4">
      <DynamicRecordTable
        fields={SAMPLE_FIELDS}
        rows={SAMPLE_ROWS}
        total={2}
        page={1}
        pageSize={25}
        search=""
        onSearchChange={() => undefined}
        onPageChange={() => undefined}
        onPageSizeChange={() => undefined}
        onSortChange={() => undefined}
        onEdit={() => undefined}
        onDelete={() => undefined}
      />
    </div>
  ),
};

export const CustomFieldBuilder: Story = {
  render: () => (
    <div className="p-4 max-w-lg">
      <CustomFieldCreator onAdd={async () => true} />
    </div>
  ),
};

const ColumnManagerDemo: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [visible, setVisible] = useState(['name', 'email', 'custom:shirt']);
  return (
    <div className="p-4">
      <Button variant="primary" onClick={() => setOpen(true)}>
        Manage Columns
      </Button>
      <ColumnManagerModal
        isOpen={open}
        columns={[
          { key: 'name', title: 'Name', typeBadge: 'Built-in' },
          { key: 'email', title: 'Email', typeBadge: 'Built-in' },
          {
            key: 'custom:shirt',
            title: 'T-Shirt Size',
            customFieldId: 'cf-1',
            customFieldLabel: 'T-Shirt Size',
            typeBadge: 'Select',
          },
        ]}
        visibleColumns={visible}
        onClose={() => setOpen(false)}
        onToggleColumn={(key) =>
          setVisible((prev) =>
            prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
          )
        }
        onShowAll={() => setVisible(['name', 'email', 'custom:shirt'])}
        onAddField={async () => true}
        onRenameField={async () => true}
        onRemoveField={() => undefined}
      />
    </div>
  );
};

export const ColumnManager: Story = {
  render: () => <ColumnManagerDemo />,
};

const TaskFormModalDemo: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<TaskFormData>({
    title: 'Extract shared UI components',
    description: 'Move reusable UI into packages/ui-common',
    projectId: 'proj-1',
    type: 'task',
    status: 'in_progress',
    priority: 'high',
    assigneeIds: ['emp-1'],
    primaryAssigneeId: 'emp-1',
    watcherIds: [],
    labels: ['frontend', 'ui-common'],
    dueDate: '2026-12-20T17:00',
  });
  return (
    <div className="p-4">
      <Button variant="primary" onClick={() => setOpen(true)}>
        Open Task Modal
      </Button>
      <TaskFormModal
        isOpen={open}
        form={form}
        projectOptions={[{ value: 'proj-1', label: 'Core Platform (CORE)' }]}
        sprintOptions={[{ value: 'sp-1', label: 'Sprint 14' }]}
        typeOptions={[
          { value: 'task', label: 'Task' },
          { value: 'bug', label: 'Bug' },
        ]}
        statusOptions={[
          { value: 'todo', label: 'To Do' },
          { value: 'in_progress', label: 'In Progress' },
        ]}
        priorityOptions={[
          { value: 'medium', label: 'Medium' },
          { value: 'high', label: 'High' },
        ]}
        memberOptions={[
          { id: 'emp-1', label: 'Aarav Sharma', meta: 'aarav@example.com' },
          { id: 'emp-2', label: 'Maya Patel', meta: 'maya@example.com' },
        ]}
        customFields={[{ id: 'cf-1', fieldKey: 'storyPoints', label: 'Story Points' }]}
        dueDateValue="2026-12-20T17:00"
        onClose={() => setOpen(false)}
        onFormChange={setForm}
        onSave={() => setOpen(false)}
      />
    </div>
  );
};

export const TaskModal: Story = {
  render: () => <TaskFormModalDemo />,
};

const ChartConfigModalDemo: React.FC = () => {
  const [open, setOpen] = useState(false);
  return (
    <div className="p-4">
      <Button variant="primary" onClick={() => setOpen(true)}>
        Open Chart Config Modal
      </Button>
      <ChartConfigModal
        isOpen={open}
        tables={[
          {
            id: 't-1',
            slug: 'deals',
            name: 'Deals',
            fields: [
              { key: 'region', label: 'Region', type: 'text' },
              { key: 'amount', label: 'Amount', type: 'number' },
            ],
          },
        ]}
        initialChart={null}
        onClose={() => setOpen(false)}
        onSave={() => setOpen(false)}
      />
    </div>
  );
};

export const ChartConfig: Story = {
  render: () => <ChartConfigModalDemo />,
};

export const ChartGrid: Story = {
  render: () => (
    <div className="p-4">
      <ChartGridPanel
        manage
        charts={[
          {
            id: 'c-1',
            name: 'Revenue by Region',
            description: 'Closed won deals grouped by region',
            placement: 'dashboard',
          },
        ]}
        onCreateClick={() => undefined}
        onTogglePin={() => undefined}
        onEditChart={() => undefined}
        onDeleteChart={() => undefined}
        renderChart={(chart) => (
          <div className="p-6 text-sm text-[var(--text-muted)] border border-dashed border-[var(--border)] rounded-lg">
            Chart preview for {chart.name}
          </div>
        )}
      />
    </div>
  ),
};

const EditableCellDemo: React.FC = () => {
  const [name, setName] = useState('Aarav Mehta');
  const [status, setStatus] = useState('qualified');
  return (
    <div className="flex flex-wrap items-center gap-4 p-4">
      <EditableCell value={name} ariaLabel="Lead name" onCommit={(next) => setName(next)} />
      <EditableCell
        type="select"
        value={status}
        ariaLabel="Lead status"
        options={[
          { value: 'new', label: 'New' },
          { value: 'contacted', label: 'Contacted' },
          { value: 'qualified', label: 'Qualified' },
        ]}
        onCommit={(next) => setStatus(next)}
        renderDisplay={(v) => <StatusPill label={v} tone={v === 'qualified' ? 'warning' : 'info'} dot={false} />}
      />
    </div>
  );
};

export const InlineEditableCell: Story = {
  render: () => <EditableCellDemo />,
};

const ResourceTableDemo: React.FC = () => {
  const [rows, setRows] = useState([
    { id: '1', name: 'Aarav Mehta', company: 'Acme Solutions', status: 'new' },
    { id: '2', name: 'Priya Nair', company: 'Horizon Tech', status: 'qualified' },
  ]);
  const [search, setSearch] = useState('');
  return (
    <div className="p-4">
      <ResourceTableShell
        title="Leads"
        total={rows.length}
        rows={rows}
        createLabel="New lead"
        onCreateClick={() => undefined}
        searchValue={search}
        onSearchChange={setSearch}
        page={1}
        pageSize={25}
        onPageChange={() => undefined}
        onPageSizeChange={() => undefined}
        columns={[
          {
            key: 'name',
            title: 'Name',
            render: (r) => (
              <EditableCell
                value={r.name}
                ariaLabel="Name"
                onCommit={(next) =>
                  setRows((prev) => prev.map((item) => (item.id === r.id ? { ...item, name: next } : item)))
                }
              />
            ),
          },
          { key: 'company', title: 'Company', render: (r) => r.company },
          {
            key: 'status',
            title: 'Status',
            render: (r) => <StatusPill label={r.status} tone="info" dot={false} />,
          },
        ]}
      />
    </div>
  );
};

export const ResourceTable: Story = {
  render: () => <ResourceTableDemo />,
};
