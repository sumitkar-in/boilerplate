import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from './Button';
import { Input, Select } from './FormControls';

export type CustomFieldType = 'text' | 'number' | 'date' | 'select';

export interface CustomFieldInput {
  label: string;
  type: CustomFieldType;
  options?: string[];
}

export interface CustomFieldCreatorProps {
  onAdd: (input: CustomFieldInput) => Promise<unknown> | unknown;
  hintText?: string;
  labelText?: string;
  placeholderText?: string;
  typeLabelText?: string;
  optionsLabelText?: string;
  optionsPlaceholderText?: string;
  optionsHelperText?: string;
  addLabel?: string;
  savingLabel?: string;
  typeLabels?: Record<CustomFieldType, string>;
}

export const CustomFieldCreator: React.FC<CustomFieldCreatorProps> = ({
  onAdd,
  hintText = 'Add custom fields to capture additional structured data.',
  labelText = 'Field label',
  placeholderText = 'e.g. T-shirt size',
  typeLabelText = 'Field type',
  optionsLabelText = 'Options',
  optionsPlaceholderText = 'Small, Medium, Large',
  optionsHelperText = 'Comma-separated options',
  addLabel = 'Add field',
  savingLabel = 'Saving…',
  typeLabels = { text: 'Text', number: 'Number', date: 'Date', select: 'Select' },
}) => {
  const [label, setLabel] = useState('');
  const [type, setType] = useState<CustomFieldType>('text');
  const [options, setOptions] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  async function handleAdd() {
    if (!label.trim()) return;
    setIsAdding(true);
    const created = await onAdd({
      label: label.trim(),
      type,
      options:
        type === 'select'
          ? options
              .split(',')
              .map((opt) => opt.trim())
              .filter(Boolean)
          : undefined,
    });
    setIsAdding(false);
    if (created !== false) {
      setLabel('');
      setType('text');
      setOptions('');
    }
  }

  return (
    <div className="flex flex-col gap-3 pt-3 border-t border-[var(--border)]">
      <p className="text-xs text-[var(--text-muted)]">{hintText}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label={labelText}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={placeholderText}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleAdd();
          }}
        />
        <Select
          label={typeLabelText}
          value={type}
          onChange={(e) => setType(e.target.value as CustomFieldType)}
          options={[
            { label: typeLabels.text, value: 'text' },
            { label: typeLabels.number, value: 'number' },
            { label: typeLabels.date, value: 'date' },
            { label: typeLabels.select, value: 'select' },
          ]}
        />
      </div>
      {type === 'select' && (
        <Input
          label={optionsLabelText}
          value={options}
          onChange={(e) => setOptions(e.target.value)}
          placeholder={optionsPlaceholderText}
          helperText={optionsHelperText}
        />
      )}
      <div className="flex justify-end">
        <Button
          variant="primary"
          size="sm"
          onClick={() => void handleAdd()}
          disabled={!label.trim() || isAdding}
        >
          <Plus size={14} aria-hidden="true" />
          {isAdding ? savingLabel : addLabel}
        </Button>
      </div>
    </div>
  );
};
