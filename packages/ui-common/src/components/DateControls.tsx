import React from 'react';
import { Calendar } from 'lucide-react';

export interface DateInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  label?: string;
  value: string;
  onChange: (isoDate: string) => void;
  timezone?: string;
  error?: string;
}

export const DateInput: React.FC<DateInputProps> = ({
  label,
  value,
  onChange,
  timezone,
  error,
  className = '',
  ...props
}) => {
  const generatedId = React.useId();
  const inputId = props.id ?? generatedId;
  const errorId = `${inputId}-error`;
  return (
    <div className="ui-field">
      {label && (
        <label htmlFor={inputId} className="ui-field__label flex items-center gap-1.5">
          <span>{label}</span>
          {timezone && <span className="text-xs opacity-60">({timezone})</span>}
        </label>
      )}
      <div className="relative flex items-center">
        <Calendar className="w-4 h-4 opacity-50 me-1.5 shrink-0" aria-hidden="true" />
        <input
          id={inputId}
          type="date"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          value={value.slice(0, 10)}
          onChange={(e) => onChange(e.target.value)}
          className={`ui-input ${error ? 'ui-input--error' : ''} ${className}`.trim()}
          {...props}
        />
      </div>
      {error && <span id={errorId} role="alert" className="ui-field__error">{error}</span>}
    </div>
  );
};

export interface DateRange {
  from: string;
  to: string;
}

export interface DateRangePickerProps {
  label?: string;
  value: DateRange;
  onChange: (range: DateRange) => void;
  fromLabel?: string;
  toLabel?: string;
  timezone?: string;
}

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  label,
  value,
  onChange,
  fromLabel = 'From',
  toLabel = 'To',
  timezone,
}) => (
  <div className="ui-field">
    {label && <span className="ui-field__label">{label}</span>}
    <div className="flex flex-wrap items-end gap-2">
      <DateInput
        label={fromLabel}
        value={value.from}
        timezone={timezone}
        onChange={(from) => onChange({ ...value, from })}
      />
      <DateInput
        label={toLabel}
        value={value.to}
        timezone={timezone}
        onChange={(to) => onChange({ ...value, to })}
      />
    </div>
  </div>
);

export interface FiscalPeriodPreset {
  id: string;
  label: string;
  range: DateRange;
}

export interface FiscalPeriodPickerProps {
  label?: string;
  presets: FiscalPeriodPreset[];
  value: string;
  onChange: (presetId: string, range: DateRange) => void;
}

export const FiscalPeriodPicker: React.FC<FiscalPeriodPickerProps> = ({
  label,
  presets,
  value,
  onChange,
}) => {
  const selectId = React.useId();
  return (
    <div className="ui-field">
      {label && <label htmlFor={selectId} className="ui-field__label">{label}</label>}
      <select
        id={selectId}
        className="ui-select"
        value={value}
        onChange={(e) => {
          const found = presets.find((p) => p.id === e.target.value);
          if (found) onChange(found.id, found.range);
        }}
      >
        {presets.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label} ({p.range.from} - {p.range.to})
          </option>
        ))}
      </select>
    </div>
  );
};
