import React, { useState } from 'react';
import { Button } from '../Button';
import { Input, Select } from '../FormControls';

export interface ActivityFormProps {
  typeOptions: Array<{ value: string; label: string }>;
  typeLabel?: string;
  subjectLabel?: string;
  submitLabel?: string;
  onAdd: (input: { type: string; subject: string }) => Promise<void> | void;
}

export const ActivityForm: React.FC<ActivityFormProps> = ({
  typeOptions,
  typeLabel = 'Activity Type',
  subjectLabel = 'Subject',
  submitLabel = 'Add Activity',
  onAdd,
}) => {
  const [type, setType] = useState<string>(typeOptions[0]?.value ?? '');
  const [subject, setSubject] = useState('');

  return (
    <div className="ui-stack flex flex-col gap-3">
      <Select
        label={typeLabel}
        value={type}
        options={typeOptions}
        onChange={(e) => setType(e.target.value)}
      />
      <Input
        label={subjectLabel}
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
      />
      <Button
        size="sm"
        variant="secondary"
        disabled={!subject.trim()}
        onClick={() => void Promise.resolve(onAdd({ type, subject: subject.trim() })).then(() => setSubject(''))}
      >
        {submitLabel}
      </Button>
    </div>
  );
};
