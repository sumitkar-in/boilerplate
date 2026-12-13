import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Home, Inbox, Settings } from 'lucide-react';
import {
  AdvancedDataTable,
  AppIcon,
  AsyncBoundary,
  Button,
  Checkbox,
  ColorSwatchMenu,
  ConfirmDialog,
  CsvActionButtons,
  DateRangeFilterBar,
  Drawer,
  EmptyState,
  FilterButton,
  ImpersonationBanner,
  Input,
  LoadingSpinner,
  Modal,
  MultiSelectList,
  NoteCard,
  NoteComposerModal,
  NoteSection,
  PageShell,
  PillsInput,
  ProjectSettingsDialog,
  RowActions,
  SchemaFormModal,
  SearchBar,
  SearchableSelect,
  Select,
  SettingsPanel,
  SettingsSaveBar,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  Skeleton,
  Switch,
  TagChip,
  TaskFilterBar,
  TenantReactContext,
  TenantSwitcher,
  Textarea,
  ThemeToggle,
  ToastProvider,
  useToast,
  type TenantContextValue,
} from '../index';

const meta: Meta = { title: 'Shared/Core UI Common' };
export default meta;
type Story = StoryObj;

const ButtonsAndFormsDemo: React.FC = () => {
  const [text, setText] = React.useState('Hello');
  const [sel, setSel] = React.useState('in');
  const [searchSel, setSearchSel] = React.useState('opt1');
  const [checked, setChecked] = React.useState(true);
  const [pills, setPills] = React.useState(['finance', 'payroll']);
  return (
    <div className="flex flex-col gap-4 max-w-xl">
      <div className="flex flex-wrap gap-2">
        <Button variant="primary">Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="outline">Outline</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="danger">Danger</Button>
        <Button isLoading>Loading</Button>
      </div>
      <Input label="Text input" value={text} onChange={(e) => setText(e.target.value)} />
      <Select label="Country" value={sel} onChange={(e) => setSel(e.target.value)} options={[{ value: 'in', label: 'India' }, { value: 'us', label: 'USA' }]} />
      <SearchableSelect label="Searchable" value={searchSel} onValueChange={setSearchSel} options={[{ value: 'opt1', label: 'Option 1' }, { value: 'opt2', label: 'Option 2' }]} />
      <Textarea label="Notes" defaultValue="Sample multiline text" />
      <Checkbox label="Enable feature" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
      <PillsInput label="Tags" value={pills} onChange={setPills} />
    </div>
  );
};

const OverlaysAndStatesDemo: React.FC = () => {
  const [modalOpen, setModalOpen] = React.useState(false);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const { showToast } = useToast();
  return (
    <div className="flex flex-col gap-4 max-w-xl">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => setModalOpen(true)}>Open Modal</Button>
        <Button size="sm" variant="outline" onClick={() => setDrawerOpen(true)}>Open Drawer</Button>
        <Button size="sm" variant="danger" onClick={() => setConfirmOpen(true)}>Open Confirm</Button>
        <Button size="sm" variant="secondary" onClick={() => showToast('Saved successfully', 'success')}>Show Toast</Button>
      </div>
      <LoadingSpinner label="Loading data..." />
      <Skeleton height="24px" />
      <EmptyState title="No records" description="Create your first item to get started." icon={<Inbox className="w-6 h-6" />} />
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Sample Modal">Modal body</Modal>
      <Drawer isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} title="Sample Drawer">Drawer body</Drawer>
      <ConfirmDialog isOpen={confirmOpen} title="Delete item?" message="This cannot be undone." danger onConfirm={() => setConfirmOpen(false)} onCancel={() => setConfirmOpen(false)} />
    </div>
  );
};

const TableAndNavigationDemo: React.FC = () => {
  const [slug, setSlug] = React.useState('demo');
  const tenantCtx: TenantContextValue = {
    status: 'authenticated',
    user: {
      userId: '1',
      email: 'owner@demo.test',
      fullName: 'Demo Owner',
      twoFactorEnabled: false,
      isSuperAdmin: false,
    },
    tenantId: 't1',
    tenantSlug: slug,
    role: 'owner',
    sessionType: 'tenant',
    impersonatedBy: null,
    impersonatedByEmail: null,
    enabledFeatureKeys: new Set(['notes']),
    login: async () => ({ twoFactorRequired: false }),
    loginSuperAdmin: async () => ({ twoFactorRequired: false }),
    verifyTwoFactor: async () => {},
    logout: async () => {},
    refreshMe: async () => {},
  };
  return (
    <TenantReactContext.Provider value={tenantCtx}>
      <div className="flex flex-col gap-6">
        <TenantSwitcher tenants={[{ id: '1', name: 'Demo', slug: 'demo' }, { id: '2', name: 'Acme', slug: 'acme' }]} onSelectTenant={setSlug} />
        <div className="h-64 border border-[var(--border)] rounded-lg overflow-hidden flex">
          <Sidebar>
            <SidebarHeader>Workspace</SidebarHeader>
            <SidebarContent>
              <SidebarGroup>
                <SidebarGroupLabel>Main</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    <SidebarMenuItem><SidebarMenuButton isActive><Home className="w-4 h-4" /> Home</SidebarMenuButton></SidebarMenuItem>
                    <SidebarMenuItem><SidebarMenuButton><Settings className="w-4 h-4" /> Settings</SidebarMenuButton></SidebarMenuItem>
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </SidebarContent>
            <SidebarFooter>v1.0</SidebarFooter>
          </Sidebar>
          <div className="flex-1 p-4 overflow-auto">
            <AdvancedDataTable
              data={[{ id: '1', name: 'Item A', status: 'Active' }, { id: '2', name: 'Item B', status: 'Draft' }]}
              rowKey={(r) => r.id}
              columns={[{ key: 'name', title: 'Name', render: (r) => r.name }, { key: 'status', title: 'Status', render: (r) => r.status }]}
            />
          </div>
        </div>
      </div>
    </TenantReactContext.Provider>
  );
};

const ThemeToggleDemo: React.FC = () => {
  const [theme, setTheme] = React.useState<'light' | 'dark'>('light');
  return <ThemeToggle theme={theme} onToggle={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))} showLabel />;
};

const SwitchDemo: React.FC = () => {
  const [enabled, setEnabled] = React.useState(true);
  return <Switch checked={enabled} onChange={setEnabled} label="Enable notifications" />;
};

const FilterButtonDemo: React.FC = () => {
  const [filter, setFilter] = React.useState<'active' | 'archived' | 'all'>('active');
  return (
    <div className="flex flex-wrap gap-2">
      <FilterButton active={filter === 'active'} label="Active" count={12} onClick={() => setFilter('active')} />
      <FilterButton active={filter === 'archived'} label="Archived" count={3} onClick={() => setFilter('archived')} />
      <FilterButton active={filter === 'all'} label="All" count={15} onClick={() => setFilter('all')} />
    </div>
  );
};

const MultiSelectListDemo: React.FC = () => {
  const [selectedIds, setSelectedIds] = React.useState<string[]>(['u1']);
  return (
    <MultiSelectList
      title="Default Assignees"
      options={[
        { id: 'u1', label: 'Aarav Sharma' },
        { id: 'u2', label: 'Priya Nair' },
        { id: 'u3', label: 'Rohan Mehta' },
      ]}
      selected={selectedIds}
      onChange={setSelectedIds}
    />
  );
};

const SettingsPanelDemo: React.FC = () => (
  <SettingsPanel title="Workspace Preferences" icon={<Settings className="w-4 h-4" />}>
    <p className="text-sm text-[var(--text-muted)] m-0">Configure workspace defaults and retention rules.</p>
  </SettingsPanel>
);

const SettingsSaveBarDemo: React.FC = () => {
  const [saving, setSaving] = React.useState(false);
  return (
    <SettingsSaveBar saving={saving} onReset={() => setSaving(false)} onSave={() => setSaving((s) => !s)} />
  );
};

export const ButtonsAndForms: Story = { render: () => <ButtonsAndFormsDemo /> };
export const OverlaysAndStates: Story = { render: () => <ToastProvider><OverlaysAndStatesDemo /></ToastProvider> };
export const TableAndNavigation: Story = { render: () => <TableAndNavigationDemo /> };
export const AppIconItem: Story = {
  name: 'AppIcon',
  render: () => (
    <div className="flex flex-wrap items-center gap-4">
      <AppIcon name="dashboard" size={18} />
      <AppIcon name="accounting" size={18} />
      <AppIcon name="crm" size={18} />
      <AppIcon name="employees" size={18} />
      <AppIcon name="notes" size={18} />
    </div>
  ),
};
export const DateRangeFilterBarItem: Story = {
  name: 'DateRangeFilterBar',
  render: () => <DateRangeFilterBar onApply={() => undefined} />,
};
export const FilterButtonItem: Story = { name: 'FilterButton', render: () => <FilterButtonDemo /> };
export const ImpersonationBannerItem: Story = {
  name: 'ImpersonationBanner',
  render: () => (
    <ImpersonationBanner
      label="Impersonation mode"
      details="Viewing Jane Doe in acme"
      meta="Role: admin · by superadmin@example.com"
      onExit={() => undefined}
    />
  ),
};
export const MultiSelectListItem: Story = { name: 'MultiSelectList', render: () => <MultiSelectListDemo /> };
export const RowActionsItem: Story = {
  name: 'RowActions',
  render: () => <RowActions onNotes={() => undefined} onEdit={() => undefined} onDelete={() => undefined} />,
};
const SchemaFormModalDemo: React.FC = () => {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open Schema Form Modal</Button>
      <SchemaFormModal
        isOpen={open}
        title="Create Record"
        fields={[
          { key: 'name', label: 'Name', required: true },
          { key: 'email', label: 'Email', type: 'email' },
          { key: 'active', label: 'Active', type: 'checkbox' },
        ]}
        initial={{ name: '', email: '', active: 'true' }}
        isSubmitting={false}
        onClose={() => setOpen(false)}
        onSubmit={() => setOpen(false)}
      />
    </>
  );
};
export const SchemaFormModalItem: Story = { name: 'SchemaFormModal', render: () => <SchemaFormModalDemo /> };
export const SettingsPanelItem: Story = { name: 'SettingsPanel', render: () => <SettingsPanelDemo /> };
export const SettingsSaveBarItem: Story = { name: 'SettingsSaveBar', render: () => <SettingsSaveBarDemo /> };
export const SwitchItem: Story = { name: 'Switch', render: () => <SwitchDemo /> };
export const ThemeToggleItem: Story = { name: 'ThemeToggle', render: () => <ThemeToggleDemo /> };
const PageShellDemo: React.FC = () => {
  const [tab, setTab] = React.useState('overview');
  return (
    <PageShell
      title="Module Overview"
      subtitle="Standard module page frame with header, tabs, and body"
      breadcrumbs={[{ label: 'Home', href: '#' }, { label: 'Overview' }]}
      actions={<Button size="sm">New Item</Button>}
      tabs={{
        items: [
          { id: 'overview', label: 'Overview' },
          { id: 'settings', label: 'Settings' },
        ],
        activeId: tab,
        onChange: setTab,
      }}
    >
      <div className="rounded-lg border border-[var(--border)] p-4 text-sm">Active tab: {tab}</div>
    </PageShell>
  );
};
export const PageShellItem: Story = { name: 'PageShell', render: () => <PageShellDemo /> };
const AsyncBoundaryDemo: React.FC = () => {
  const [mode, setMode] = React.useState<'ready' | 'loading' | 'error' | 'empty'>('ready');
  return (
    <div className="flex flex-col gap-4 max-w-xl">
      <div className="flex flex-wrap gap-2">
        {(['ready', 'loading', 'error', 'empty'] as const).map((m) => (
          <Button key={m} size="sm" variant={mode === m ? 'primary' : 'outline'} onClick={() => setMode(m)}>
            {m}
          </Button>
        ))}
      </div>
      <AsyncBoundary
        loading={mode === 'loading'}
        error={mode === 'error' ? 'Network request failed (500)' : undefined}
        empty={mode === 'empty'}
        errorTitle="Failed to load records"
        emptyTitle="No records yet"
        emptyDescription="Create your first record to get started."
        onRetry={() => setMode('ready')}
      >
        <div className="rounded-lg border border-[var(--border)] p-4 text-sm">Loaded content</div>
      </AsyncBoundary>
    </div>
  );
};
export const AsyncBoundaryItem: Story = { name: 'AsyncBoundary', render: () => <AsyncBoundaryDemo /> };
const SearchBarDemo: React.FC = () => {
  const [q, setQ] = React.useState('');
  return <SearchBar value={q} onChange={setQ} placeholder="Search notes..." />;
};
export const SearchBarItem: Story = { name: 'SearchBar', render: () => <SearchBarDemo /> };
export const TagChipItem: Story = {
  name: 'TagChip',
  render: () => (
    <div className="flex flex-wrap gap-2">
      <TagChip label="Finance" onRemove={() => undefined} />
      <TagChip label="Urgent" onRemove={() => undefined} />
    </div>
  ),
};
export const ColorSwatchMenuItem: Story = {
  name: 'ColorSwatchMenu',
  render: () => (
    <ColorSwatchMenu
      colors={[
        { key: 'default', label: 'Default' },
        { key: 'amber', label: 'Amber' },
        { key: 'sky', label: 'Sky' },
      ]}
      onSelect={() => undefined}
    />
  ),
};
const NoteComposerModalDemo: React.FC = () => {
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState({ title: '', content: '' });
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open Note Composer</Button>
      <NoteComposerModal
        open={open}
        value={draft}
        isSubmitting={false}
        onChange={setDraft}
        onCancel={() => setOpen(false)}
        onSave={() => setOpen(false)}
      />
    </>
  );
};
export const NoteComposerModalItem: Story = { name: 'NoteComposerModal', render: () => <NoteComposerModalDemo /> };
export const CsvActionButtonsItem: Story = {
  name: 'CsvActionButtons',
  render: () => (
    <div className="flex items-center gap-2">
      <CsvActionButtons onImportFile={() => undefined} onExport={() => undefined} />
    </div>
  ),
};
export const NoteCardItem: Story = {
  name: 'NoteCard',
  render: () => (
    <div className="max-w-xs">
      <NoteCard
        note={{ id: '1', title: 'Q4 Priorities', content: 'Finalize payroll & GST setup', status: 'active', labels: ['finance'], pinned: true }}
        colors={[{ key: 'default', label: 'Default' }, { key: 'amber', label: 'Amber' }]}
        onPatchNote={() => undefined}
        onEdit={() => undefined}
        onTrash={() => undefined}
        onDelete={() => undefined}
        onDuplicate={() => undefined}
        onCopy={() => undefined}
      />
    </div>
  ),
};
export const NoteSectionItem: Story = {
  name: 'NoteSection',
  render: () => (
    <NoteSection title="Pinned">
      <div className="rounded-lg border border-[var(--border)] p-3 text-sm">Sample note card</div>
    </NoteSection>
  ),
};
export const TaskFilterBarItem: Story = {
  name: 'TaskFilterBar',
  render: () => (
    <TaskFilterBar
      search=""
      status=""
      type=""
      priority=""
      assigneeIds={[]}
      statusOptions={[{ key: 'todo', label: 'To Do' }, { key: 'done', label: 'Done' }]}
      typeOptions={[{ key: 'task', label: 'Task' }, { key: 'bug', label: 'Bug' }]}
      priorityOptions={[{ key: 'high', label: 'High' }, { key: 'medium', label: 'Medium' }]}
      assigneeOptions={[{ id: '1', name: 'Asha' }]}
      onSearch={() => undefined}
      onStatus={() => undefined}
      onType={() => undefined}
      onPriority={() => undefined}
      onAssignees={() => undefined}
      onClear={() => undefined}
    />
  ),
};
const ProjectSettingsDialogDemo: React.FC = () => {
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ id: 'p1', name: 'Core Platform', code: 'CORE', description: '' });
  const [fieldForm, setFieldForm] = React.useState<{ label: string; type: 'text' | 'number' | 'date' | 'select'; options: string }>({ label: '', type: 'text', options: '' });
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open Project Settings</Button>
      <ProjectSettingsDialog
        isOpen={open}
        projects={[{ id: 'p1', name: 'Core Platform', code: 'CORE', description: 'Main project' }]}
        form={form}
        customFields={[]}
        fieldForm={fieldForm}
        onClose={() => setOpen(false)}
        onForm={setForm}
        onFieldForm={setFieldForm}
        onEdit={() => undefined}
        onSave={() => setOpen(false)}
        onSaveCustomField={() => undefined}
      />
    </>
  );
};
export const ProjectSettingsDialogItem: Story = { name: 'ProjectSettingsDialog', render: () => <ProjectSettingsDialogDemo /> };
