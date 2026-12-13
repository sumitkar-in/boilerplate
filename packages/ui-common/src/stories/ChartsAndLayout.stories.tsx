import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  AccessibleChart,
  Button,
  Calendar,
  CalendarAgenda,
  CalendarMonthGrid,
  CommandPalette,
  DiffViewer,
  TeamCalendar,
} from '../index';

const meta: Meta = { title: 'Shared/Charts and Layout' };
export default meta;
type Story = StoryObj;

const SAMPLE_DATA = [
  { month: 'Oct', inflow: 400, outflow: 240 },
  { month: 'Nov', inflow: 520, outflow: 310 },
];

const SAMPLE_SERIES = [
  { key: 'inflow', label: 'Inflow', color: '#0ea5e9' },
  { key: 'outflow', label: 'Outflow', color: '#f43f5e' },
];

export const AccessibleChartBar: Story = {
  name: 'AccessibleChart (Bar)',
  render: () => (
    <div className="max-w-md">
      <AccessibleChart title="Bar Chart" kind="bar" xKey="month" data={SAMPLE_DATA} series={SAMPLE_SERIES} />
    </div>
  ),
};

export const AccessibleChartStacked: Story = {
  name: 'AccessibleChart (Stacked)',
  render: () => (
    <div className="max-w-md">
      <AccessibleChart title="Stacked Chart" kind="stacked" xKey="month" data={SAMPLE_DATA} series={SAMPLE_SERIES} />
    </div>
  ),
};

export const AccessibleChartLine: Story = {
  name: 'AccessibleChart (Line)',
  render: () => (
    <div className="max-w-md">
      <AccessibleChart title="Line Chart" kind="line" xKey="month" data={SAMPLE_DATA} series={SAMPLE_SERIES} />
    </div>
  ),
};

export const AccessibleChartDonut: Story = {
  name: 'AccessibleChart (Donut)',
  render: () => (
    <div className="max-w-md">
      <AccessibleChart title="Donut Chart" kind="donut" xKey="month" data={SAMPLE_DATA} series={SAMPLE_SERIES} />
    </div>
  ),
};

export const CalendarStory: Story = {
  name: 'Calendar',
  render: () => (
    <div className="max-w-2xl">
      <Calendar
        monthLabel="December 2026"
        days={['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']}
        events={[{ id: '1', date: '2026-12-03', title: 'Payroll Run' }]}
      />
    </div>
  ),
};

export const TeamCalendarStory: Story = {
  name: 'TeamCalendar',
  render: () => (
    <div className="max-w-2xl">
      <TeamCalendar
        members={['Asha', 'Ravi']}
        dates={['2026-12-12', '2026-12-13']}
        events={[{ id: '1', date: '2026-12-12', title: 'Leave', memberName: 'Asha' }]}
      />
    </div>
  ),
};

export const CalendarMonthGridStory: Story = {
  name: 'CalendarMonthGrid',
  render: () => {
    const base = new Date(2026, 11, 1);
    const days = Array.from({ length: 14 }, (_, i) => {
      const date = new Date(2026, 11, i + 1);
      return {
        key: `2026-12-${String(i + 1).padStart(2, '0')}`,
        date,
        dayNumber: i + 1,
        isCurrentMonth: true,
        isToday: i === 11,
        events: i === 2 ? [{ id: 'e1', title: 'Payroll Run', status: 'confirmed' }] : [],
      };
    });
    return (
      <CalendarMonthGrid
        monthLabel={base.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
        weekdayLabels={['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']}
        days={days}
        selectedKey="2026-12-12"
        onSelectDate={() => undefined}
        onPrevMonth={() => undefined}
        onToday={() => undefined}
        onNextMonth={() => undefined}
      />
    );
  },
};

export const CalendarAgendaStory: Story = {
  name: 'CalendarAgenda',
  render: () => (
    <CalendarAgenda
      weekdayLabel="Sat"
      dateLabel="Dec 12"
      events={[
        { id: '1', title: 'Sprint Review', timeLabel: '10:00 AM - 11:00 AM', location: 'Room A', description: 'Demo new UI components' },
      ]}
    />
  ),
};

export const DiffViewerStory: Story = {
  name: 'DiffViewer',
  render: () => (
    <div className="max-w-xl">
      <DiffViewer
        before={'status: draft\namount: 1000'}
        after={'status: approved\namount: 1200'}
      />
    </div>
  ),
};

const CommandPaletteDemo: React.FC = () => {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        Open Command Palette
      </Button>
      <CommandPalette
        isOpen={open}
        onClose={() => setOpen(false)}
        items={[
          { id: '1', label: 'New Voucher', group: 'Accounting', onSelect: () => setOpen(false) },
          { id: '2', label: 'Run Payroll', group: 'Payroll', onSelect: () => setOpen(false) },
        ]}
      />
    </>
  );
};

export const CommandPaletteStory: Story = {
  name: 'CommandPalette',
  render: () => <CommandPaletteDemo />,
};
