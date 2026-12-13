import React from 'react';
import { Eye, EyeOff } from 'lucide-react';

export type IdentifierKind = 'pan' | 'aadhaar' | 'uan' | 'generic';

export function maskIdentifier(value: string, visibleTail = 4): string {
  const clean = value.trim();
  if (clean.length <= visibleTail) return clean;
  return `${'*'.repeat(clean.length - visibleTail)}${clean.slice(-visibleTail)}`;
}

export interface IdentifierFieldProps {
  label: string;
  maskedValue: string;
  revealedValue?: string | null;
  onReveal?: () => Promise<string> | string | void;
  revealLabel?: string;
  hideLabel?: string;
}

export const IdentifierField: React.FC<IdentifierFieldProps> = ({
  label,
  maskedValue,
  revealedValue: controlledValue = null,
  onReveal,
  revealLabel = 'Reveal',
  hideLabel = 'Hide',
}) => {
  const [revealed, setRevealed] = React.useState(false);
  const [localValue, setLocalValue] = React.useState<string | null>(controlledValue);

  const toggle = async () => {
    if (revealed) {
      setRevealed(false);
      return;
    }
    if (onReveal && localValue === null) {
      const res = await onReveal();
      if (typeof res === 'string') setLocalValue(res);
    }
    setRevealed(true);
  };

  const display = revealed ? (controlledValue ?? localValue ?? maskedValue) : maskedValue;

  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="opacity-70">{label}</span>
      <div className="flex items-center gap-1.5 font-mono">
        <span>{display}</span>
        {onReveal && (
          <button
            type="button"
            aria-label={revealed ? hideLabel : revealLabel}
            aria-pressed={revealed}
            onClick={() => void toggle()}
            className="p-1 opacity-70 hover:opacity-100"
          >
            {revealed ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
        )}
      </div>
    </div>
  );
};

export interface IdentifierInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  label?: string;
  kind?: IdentifierKind;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

export const IdentifierInput: React.FC<IdentifierInputProps> = ({
  label,
  kind = 'generic',
  value,
  onChange,
  error,
  className = '',
  ...props
}) => {
  const [show, setShow] = React.useState(false);
  const generatedId = React.useId();
  const inputId = props.id ?? generatedId;
  const errorId = `${inputId}-error`;
  return (
    <div className="ui-field">
      {label && <label htmlFor={inputId} className="ui-field__label">{label}</label>}
      <div className="flex items-center gap-1.5">
        <input
          id={inputId}
          type={show ? 'text' : 'password'}
          value={value}
          data-identifier-kind={kind}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className={`ui-input font-mono ${error ? 'ui-input--error' : ''} ${className}`.trim()}
          {...props}
        />
        <button
          type="button"
          onClick={() => setShow((prev) => !prev)}
          className="p-2 border border-[var(--border)] rounded"
          aria-label={show ? 'Hide' : 'Show'}
          aria-pressed={show}
        >
          {show ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
        </button>
      </div>
      {error && <span id={errorId} role="alert" className="ui-field__error">{error}</span>}
    </div>
  );
};
