import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ApprovalInbox,
  AttendanceCalendar,
  EmployeeCard,
  EmployeeDocumentList,
  EmployeeProfileTabs,
  HolidayListCard,
  LeaveBalanceCard,
  LeaveRequestForm,
  OrgChart,
  PunchButton,
  RecruitmentPipeline,
  RegularisationCard,
  ReviewForm,
  ShiftRoster,
} from '../index';

const meta: Meta = { title: 'Modules/HRMS' };
export default meta;
type Story = StoryObj;

const EmployeeProfileTabsDemo: React.FC = () => {
  const [tab, setTab] = React.useState('overview');
  return (
    <EmployeeProfileTabs activeTab={tab} onTabChange={setTab}>
      <div className="p-3 text-sm text-[var(--text-muted)]">Selected tab: {tab}</div>
    </EmployeeProfileTabs>
  );
};

const PunchButtonDemo: React.FC = () => {
  const [punchedIn, setPunchedIn] = React.useState(false);
  return (
    <PunchButton
      punchedIn={punchedIn}
      insideGeofence
      distanceMeters={25}
      lastPunchTime="09:30 AM"
      onPunch={() => setPunchedIn((v) => !v)}
    />
  );
};

export const EmployeeCardStory: Story = {
  name: 'EmployeeCard',
  render: () => (
    <EmployeeCard
      name="Asha Nair"
      code="EMP-042"
      designation="Senior Engineer"
      department="Platform"
      email="asha@demo.test"
      location="Bengaluru"
      statusLabel="Active"
    />
  ),
};
export const EmployeeProfileTabsStory: Story = { name: 'EmployeeProfileTabs', render: () => <EmployeeProfileTabsDemo /> };
export const LeaveBalanceCardStory: Story = {
  name: 'LeaveBalanceCard',
  render: () => (
    <LeaveBalanceCard
      balances={[
        { type: 'Casual Leave', availableDays: '8', usedDays: '4', totalDays: '12' },
        { type: 'Sick Leave', availableDays: '6', usedDays: '1', totalDays: '7' },
      ]}
    />
  ),
};
export const LeaveRequestFormStory: Story = {
  name: 'LeaveRequestForm',
  render: () => (
    <LeaveRequestForm
      leaveTypes={[{ value: 'cl', label: 'Casual Leave' }, { value: 'sl', label: 'Sick Leave' }]}
      onSubmit={() => undefined}
    />
  ),
};
export const PunchButtonStory: Story = { name: 'PunchButton', render: () => <PunchButtonDemo /> };
export const ApprovalInboxStory: Story = {
  name: 'ApprovalInbox',
  render: () => (
    <ApprovalInbox
      items={[{ id: '1', employeeName: 'Ravi', category: 'Leave', summary: '2 days CL', requestedAt: 'Today' }]}
      onApprove={() => undefined}
      onReject={() => undefined}
    />
  ),
};
export const AttendanceCalendarStory: Story = {
  name: 'AttendanceCalendar',
  render: () => (
    <AttendanceCalendar
      monthLabel="Dec 2026"
      days={[
        { date: '2026-12-01', status: 'present' },
        { date: '2026-12-02', status: 'leave' },
        { date: '2026-12-03', status: 'half_day' },
      ]}
    />
  ),
};
export const ShiftRosterStory: Story = {
  name: 'ShiftRoster',
  render: () => (
    <ShiftRoster
      dates={['2026-12-12', '2026-12-13']}
      rows={[{ employeeId: '1', employeeName: 'Asha', shifts: { '2026-12-12': 'General' } }]}
    />
  ),
};
export const OrgChartStory: Story = {
  name: 'OrgChart',
  render: () => (
    <OrgChart
      nodes={[
        {
          id: '1',
          data: { name: 'Meera', title: 'CTO', department: 'Engineering' },
          children: [{ id: '2', data: { name: 'Asha', title: 'Lead', department: 'Platform' } }],
        },
      ]}
    />
  ),
};
export const RecruitmentPipelineStory: Story = {
  name: 'RecruitmentPipeline',
  render: () => (
    <RecruitmentPipeline
      stages={[{ id: 'screen', title: 'Screening' }, { id: 'offer', title: 'Offer' }]}
      candidates={[{ id: 'c1', name: 'Kabir', role: 'Backend Dev', stageId: 'screen', stageLabel: 'Screening' }]}
    />
  ),
};
export const ReviewFormStory: Story = {
  name: 'ReviewForm',
  render: () => <ReviewForm employeeName="Asha Nair" cycleLabel="H2 2026" onSubmit={() => undefined} />,
};
export const HolidayListCardStory: Story = {
  name: 'HolidayListCard',
  render: () => (
    <div className="max-w-md">
      <HolidayListCard
        holidays={[
          { id: 'h1', date: '2026-01-26', name: 'Republic Day' },
          { id: 'h2', date: '2026-12-25', name: 'Christmas', optional: true },
        ]}
      />
    </div>
  ),
};
export const RegularisationCardStory: Story = {
  name: 'RegularisationCard',
  render: () => (
    <div className="max-w-md">
      <RegularisationCard
        employeeName="Asha Nair"
        date="2026-12-10"
        requestedIn="09:15 AM"
        requestedOut="06:30 PM"
        reason="Biometric terminal was offline during morning check-in."
        status="pending"
        canApprove
        onApprove={() => undefined}
        onReject={() => undefined}
      />
    </div>
  ),
};
export const EmployeeDocumentListStory: Story = {
  name: 'EmployeeDocumentList',
  render: () => (
    <div className="max-w-md">
      <EmployeeDocumentList
        documents={[
          { id: 'd1', title: 'Offer Letter.pdf', category: 'Employment', uploadedAt: '2026-01-10', status: 'verified' },
          { id: 'd2', title: 'PAN Card.pdf', category: 'KYC', uploadedAt: '2026-01-11', status: 'pending' },
        ]}
        onOpen={() => undefined}
      />
    </div>
  ),
};
