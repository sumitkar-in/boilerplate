import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ActivityForm,
  Button,
  ContactCard,
  DealFormModal,
  EntityTimelineDrawer,
  FunnelChart,
  KanbanBoard,
  LeadBoard,
  LeadConvertDialog,
  LeadDetail,
  LeadListView,
  PipelineWorkflowEditor,
  SegmentBuilder,
  type PipelineStage,
  type SegmentRule,
} from '../index';

const meta: Meta = { title: 'Modules/CRM' };
export default meta;
type Story = StoryObj;

const SAMPLE_STAGES = [
  { id: 'new', title: 'New' },
  { id: 'qualified', title: 'Qualified' },
  { id: 'won', title: 'Won' },
];

const SAMPLE_LEADS = [
  { id: '1', name: 'Acme Expansion', company: 'Acme Corp', stageId: 'new', stageLabel: 'New', valueMinor: '5000000', ownerName: 'Asha' },
  { id: '2', name: 'Globex Rollout', company: 'Globex', stageId: 'qualified', stageLabel: 'Qualified', valueMinor: '12000000', ownerName: 'Ravi' },
];

const LeadConvertDialogDemo: React.FC = () => {
  const [openConvert, setOpenConvert] = React.useState(false);
  return (
    <>
      <Button onClick={() => setOpenConvert(true)}>Open Lead Convert Dialog</Button>
      <LeadConvertDialog
        isOpen={openConvert}
        leadName="Acme Expansion"
        defaultAccountName="Acme Corp"
        defaultAmountMinor="5000000"
        onClose={() => setOpenConvert(false)}
        onConvert={() => setOpenConvert(false)}
      />
    </>
  );
};

const PipelineWorkflowEditorDemo: React.FC = () => {
  const [stages, setStages] = React.useState<PipelineStage[]>([
    { id: 's1', name: 'New', probability: 20 },
    { id: 's2', name: 'Proposal', probability: 60 },
  ]);
  return <PipelineWorkflowEditor stages={stages} onChange={setStages} onSave={() => undefined} />;
};

const SegmentBuilderDemo: React.FC = () => {
  const [rules, setRules] = React.useState<SegmentRule[]>([
    { id: 'r1', field: 'country', operator: 'eq', value: 'IN' },
  ]);
  return (
    <SegmentBuilder
      fields={[{ value: 'country', label: 'Country' }, { value: 'industry', label: 'Industry' }]}
      rules={rules}
      onChange={setRules}
    />
  );
};

export const LeadBoardStory: Story = {
  name: 'LeadBoard',
  render: () => <LeadBoard stages={SAMPLE_STAGES} leads={SAMPLE_LEADS} onSelectLead={() => undefined} />,
};
export const LeadListViewStory: Story = {
  name: 'LeadListView',
  render: () => (
    <LeadListView rows={SAMPLE_LEADS} total={2} page={1} pageSize={10} onPageChange={() => undefined} onSearchChange={() => undefined} />
  ),
};
export const LeadDetailStory: Story = {
  name: 'LeadDetail',
  render: () => (
    <LeadDetail
      lead={{ ...SAMPLE_LEADS[0], email: 'buyer@acme.test', phone: '+91-9800000000' }}
      activities={[{ id: 'a1', title: 'Call logged', actor: 'Asha', timestamp: 'Today' }]}
      onConvert={() => undefined}
    />
  ),
};
export const LeadConvertDialogStory: Story = { name: 'LeadConvertDialog', render: () => <LeadConvertDialogDemo /> };
export const ContactCardStory: Story = {
  name: 'ContactCard',
  render: () => <ContactCard name="Priya Sharma" role="VP Finance" email="priya@acme.test" statusLabel="Verified" />,
};
export const FunnelChartStory: Story = {
  name: 'FunnelChart',
  render: () => (
    <FunnelChart
      stages={[
        { id: 'new', label: 'New', count: 24, valueMinor: '24000000' },
        { id: 'won', label: 'Won', count: 8, valueMinor: '9500000' },
      ]}
    />
  ),
};
export const PipelineWorkflowEditorStory: Story = { name: 'PipelineWorkflowEditor', render: () => <PipelineWorkflowEditorDemo /> };
export const SegmentBuilderStory: Story = { name: 'SegmentBuilder', render: () => <SegmentBuilderDemo /> };
export const KanbanBoardStory: Story = {
  name: 'KanbanBoard',
  render: () => (
    <KanbanBoard
      columns={[
        { id: 'todo', title: 'To Do', items: [{ id: '1', title: 'Follow up' }] },
        { id: 'done', title: 'Done', items: [{ id: '2', title: 'Send quote' }] },
      ]}
      getItemId={(i) => i.id}
      renderCard={(i) => <div className="text-sm font-medium">{i.title}</div>}
    />
  ),
};
export const ActivityFormStory: Story = {
  name: 'ActivityForm',
  render: () => (
    <div className="max-w-sm">
      <ActivityForm
        typeOptions={[{ value: 'call', label: 'Call' }, { value: 'meeting', label: 'Meeting' }]}
        onAdd={() => undefined}
      />
    </div>
  ),
};
const DealFormModalDemo: React.FC = () => {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open Deal Form Modal</Button>
      <DealFormModal
        isOpen={open}
        stages={[{ id: 's1', name: 'New' }, { id: 's2', name: 'Proposal' }]}
        isSubmitting={false}
        onClose={() => setOpen(false)}
        onSubmit={() => setOpen(false)}
      />
    </>
  );
};
export const DealFormModalStory: Story = { name: 'DealFormModal', render: () => <DealFormModalDemo /> };
const EntityTimelineDrawerDemo: React.FC = () => {
  const [open, setOpen] = React.useState(false);
  const [note, setNote] = React.useState('');
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open Entity Timeline Drawer</Button>
      <EntityTimelineDrawer
        isOpen={open}
        entries={[{ id: '1', title: 'Call logged', timestamp: '2026-12-12' }]}
        noteValue={note}
        onNoteChange={setNote}
        onAddNote={() => setNote('')}
        onClose={() => setOpen(false)}
      />
    </>
  );
};
export const EntityTimelineDrawerStory: Story = { name: 'EntityTimelineDrawer', render: () => <EntityTimelineDrawerDemo /> };
