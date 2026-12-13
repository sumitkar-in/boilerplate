import React from 'react';
import { Button } from "../Button";
import { Card } from "../FeedbackContainers";
import { DateRangePicker } from "../DateControls";
import { Input, Select, Textarea } from "../FormControls";

export type LeaveDurationUnit = 'day' | 'half_day' | 'hour';

export interface LeaveRequestPayload {
  leaveType: string;
  unit: LeaveDurationUnit;
  from: string;
  to: string;
  hours?: string;
  reason: string;
}

export interface LeaveRequestFormProps {
  leaveTypes: Array<{ value: string; label: string }>;
  isSubmitting?: boolean;
  onSubmit: (payload: LeaveRequestPayload) => void;
}

export const LeaveRequestForm: React.FC<LeaveRequestFormProps> = ({
  leaveTypes,
  isSubmitting = false,
  onSubmit,
}) => {
  const [leaveType, setLeaveType] = React.useState(leaveTypes[0]?.value ?? '');
  const [unit, setUnit] = React.useState<LeaveDurationUnit>('day');
  const [range, setRange] = React.useState({ from: '', to: '' });
  const [hours, setHours] = React.useState('2');
  const [reason, setReason] = React.useState('');

  return (
    <Card title={'Request leave'}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit({ leaveType, unit, from: range.from, to: range.to, hours, reason });
        }}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label={'Leave type'}
            value={leaveType}
            options={leaveTypes}
            onChange={(e) => setLeaveType(e.target.value)}
          />
          <Select
            label={'Duration'}
            value={unit}
            options={[
              { value: 'day', label: 'Full day' },
              { value: 'half_day', label: 'Half day' },
              { value: 'hour', label: 'Hours' },
            ]}
            onChange={(e) => setUnit(e.target.value as LeaveDurationUnit)}
          />
        </div>
        <DateRangePicker value={range} onChange={setRange} />
        {unit === 'hour' && (
          <Input
            type="number"
            label="Hours"
            value={hours}
            onChange={(e) => setHours(e.target.value)}
          />
        )}
        {range.from && (
          <div className="text-xs p-2 rounded bg-sky-500/10">
            {`Preview: ${range.from} to ${range.to || range.from} (${unit})`}
          </div>
        )}
        <Textarea
          label={'Reason'}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <div className="flex justify-end">
          <Button type="submit" isLoading={isSubmitting}>
            {'Submit request'}
          </Button>
        </div>
      </form>
    </Card>
  );
};
