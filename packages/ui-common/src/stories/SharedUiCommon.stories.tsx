import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ActivityFeed,
  ApprovalPanel,
  Badge,
  Breadcrumbs,
  Card,
  DateInput,
  DateRangePicker,
  ErrorState,
  FileUpload,
  FiscalPeriodPicker,
  IdentifierField,
  IdentifierInput,
  MoneyDisplay,
  MoneyInput,
  NotificationCenter,
  PageHeader,
  PermissionDenied,
  StatCard,
  StatusPill,
  Stepper,
  Tabs,
  Timeline,
  TreeGrid,
  Wizard,
} from '../index';

const meta: Meta = { title: 'Shared/UI Common' };
export default meta;
type Story = StoryObj;

const MoneyInputDemo: React.FC = () => {
  const [minor, setMinor] = React.useState('125050');
  return <MoneyInput label="Amount" value={minor} onChange={setMinor} />;
};

const DateInputDemo: React.FC = () => {
  const [date, setDate] = React.useState('2026-12-12');
  return <DateInput label="Posting Date" value={date} timezone="Asia/Kolkata" onChange={setDate} />;
};

const DateRangePickerDemo: React.FC = () => {
  const [range, setRange] = React.useState({ from: '2026-04-01', to: '2027-03-31' });
  return <DateRangePicker label="Range" value={range} onChange={setRange} />;
};

const FiscalPeriodPickerDemo: React.FC = () => {
  const [range, setRange] = React.useState({ from: '2026-04-01', to: '2027-03-31' });
  return (
    <FiscalPeriodPicker
      label="Fiscal Period"
      value="fy26"
      presets={[{ id: 'fy26', label: 'FY 2026-27', range }]}
      onChange={(_, r) => setRange(r)}
    />
  );
};

const TabsDemo: React.FC = () => {
  const [tab, setTab] = React.useState('overview');
  return (
    <Tabs
      items={[{ id: 'overview', label: 'Overview' }, { id: 'audit', label: 'Audit' }]}
      activeId={tab}
      onChange={setTab}
    />
  );
};

const WizardDemo: React.FC = () => {
  const [step, setStep] = React.useState(0);
  return (
    <Wizard
      currentIndex={step}
      onStepChange={setStep}
      steps={[
        { id: '1', label: 'Step 1', content: <Card>Step 1 content</Card> },
        { id: '2', label: 'Step 2', content: <Card>Step 2 content</Card> },
      ]}
    />
  );
};

const IdentifierInputDemo: React.FC = () => {
  const [pan, setPan] = React.useState('ABCDE1234F');
  return <IdentifierInput label="PAN" kind="pan" value={pan} onChange={setPan} />;
};

const FileUploadDemo: React.FC = () => {
  const [file, setFile] = React.useState<File | null>(null);
  return <FileUpload label="Document" selectedFile={file} onFileSelect={setFile} progress={60} />;
};

export const MoneyInputStory: Story = { name: 'MoneyInput', render: () => <MoneyInputDemo /> };
export const MoneyDisplayStory: Story = { name: 'MoneyDisplay', render: () => <MoneyDisplay minorUnits="125050" side="dr" /> };
export const DateInputStory: Story = { name: 'DateInput', render: () => <DateInputDemo /> };
export const DateRangePickerStory: Story = { name: 'DateRangePicker', render: () => <DateRangePickerDemo /> };
export const FiscalPeriodPickerStory: Story = { name: 'FiscalPeriodPicker', render: () => <FiscalPeriodPickerDemo /> };
export const PageHeaderStory: Story = {
  name: 'PageHeader',
  render: () => (
    <PageHeader
      title="Sample Header"
      subtitle="Page structure & KPIs"
      breadcrumbs={[{ label: 'Home', href: '#' }, { label: 'Shared' }]}
      actions={
        <NotificationCenter
          unreadCount={1}
          items={[{ id: '1', title: 'Invoice posted', timestamp: '2m ago', read: false }]}
        />
      }
    />
  ),
};
export const NotificationCenterStory: Story = {
  name: 'NotificationCenter',
  render: () => (
    <NotificationCenter
      unreadCount={1}
      items={[{ id: '1', title: 'Invoice posted', timestamp: '2m ago', read: false }]}
    />
  ),
};
export const StatusPillAndBadgeStory: Story = {
  name: 'StatusPill & Badge',
  render: () => (
    <div className="flex flex-wrap gap-2">
      <StatusPill label="Active" tone="success" />
      <StatusPill label="Pending" tone="warning" />
      <StatusPill label="Failed" tone="danger" />
      <Badge tone="info">Beta</Badge>
    </div>
  ),
};
export const StatCardStory: Story = {
  name: 'StatCard',
  render: () => <StatCard label="Revenue" value={<MoneyDisplay minorUnits="9850000" />} delta="+12%" deltaTone="success" />,
};
export const BreadcrumbsStory: Story = {
  name: 'Breadcrumbs',
  render: () => <Breadcrumbs items={[{ label: 'Home', href: '#' }, { label: 'Finance', href: '#' }, { label: 'Overview' }]} />,
};
export const StepperStory: Story = {
  name: 'Stepper',
  render: () => <Stepper steps={[{ id: '1', label: 'Draft' }, { id: '2', label: 'Review' }, { id: '3', label: 'Posted' }]} currentIndex={1} />,
};
export const TabsStory: Story = { name: 'Tabs', render: () => <TabsDemo /> };
export const WizardStory: Story = { name: 'Wizard', render: () => <WizardDemo /> };
export const ApprovalPanelStory: Story = {
  name: 'ApprovalPanel',
  render: () => <ApprovalPanel status="pending" statusLabel="Pending" canDecide onApprove={() => undefined} onReject={() => undefined} />,
};
export const IdentifierInputStory: Story = { name: 'IdentifierInput', render: () => <IdentifierInputDemo /> };
export const IdentifierFieldStory: Story = {
  name: 'IdentifierField',
  render: () => <IdentifierField label="PAN (Masked)" maskedValue="******234F" onReveal={() => 'ABCDE1234F'} />,
};
export const FileUploadStory: Story = { name: 'FileUpload', render: () => <FileUploadDemo /> };
export const TimelineStory: Story = {
  name: 'Timeline',
  render: () => <Timeline entries={[{ id: '1', title: 'Updated status', actor: 'Owner', timestamp: '10:00' }]} />,
};
export const ActivityFeedStory: Story = {
  name: 'ActivityFeed',
  render: () => <ActivityFeed entries={[{ id: '2', title: 'Approved request', actor: 'Admin', timestamp: '10:05' }]} />,
};
export const TreeGridStory: Story = {
  name: 'TreeGrid',
  render: () => (
    <TreeGrid
      nodes={[{ id: '1', data: { name: 'Assets' }, children: [{ id: '2', data: { name: 'Cash' } }] }]}
      columns={[{ key: 'name', header: 'Account', render: (r) => r.name }]}
    />
  ),
};
export const ErrorStateStory: Story = {
  name: 'ErrorState',
  render: () => <ErrorState title="Failed to load" onRetry={() => undefined} />,
};
export const PermissionDeniedStory: Story = {
  name: 'PermissionDenied',
  render: () => <PermissionDenied title="Access denied" description="Missing permission." />,
};
