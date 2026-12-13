import React from 'react';
import { CURRENCY_EXPONENTS } from '@boilerplate/contracts';

/** Minor-unit exponent for a currency (ISO 4217); unknown codes fall back to 2. */
export const decimalsForCurrency = (currency: string): number =>
  (CURRENCY_EXPONENTS as Record<string, number>)[currency] ?? 2;

export interface MoneyDisplayProps {
  minorUnits: string;
  currency?: string;
  locale?: string;
  decimals?: number;
  side?: 'dr' | 'cr';
  className?: string;
}

export function formatMinorUnits(
  minorUnits: string,
  locale = 'en-IN',
  decimals = 2,
): string {
  const cleaned = minorUnits.trim().replace(/[^0-9-]/g, '') || '0';
  const negative = cleaned.startsWith('-');
  const digits = cleaned.replace(/-/g, '').padStart(decimals + 1, '0');
  const intPart = digits.slice(0, digits.length - decimals) || '0';
  const fracPart = decimals > 0 ? digits.slice(digits.length - decimals) : '';
  const formattedInt = BigInt(intPart).toLocaleString(locale);
  const sign = negative && BigInt(digits) !== 0n ? '-' : '';
  return decimals > 0 ? `${sign}${formattedInt}.${fracPart}` : `${sign}${formattedInt}`;
}

export function parseMajorToMinor(input: string, decimals = 2): string {
  const cleaned = input.replace(/[^0-9.-]/g, '');
  const negative = cleaned.startsWith('-');
  const [rawInt = '0', rawFrac = ''] = cleaned.replace(/-/g, '').split('.');
  const intPart = rawInt.replace(/\D/g, '') || '0';
  const fracPart = rawFrac.replace(/\D/g, '').padEnd(decimals, '0').slice(0, decimals);
  const combined = BigInt(`${intPart}${fracPart}`).toString();
  return negative && combined !== '0' ? `-${combined}` : combined;
}

export const MoneyDisplay: React.FC<MoneyDisplayProps> = ({
  minorUnits,
  currency = 'INR',
  locale = 'en-IN',
  decimals = decimalsForCurrency(currency),
  side,
  className = '',
}) => {
  const formatted = formatMinorUnits(minorUnits, locale, decimals);
  const sideColor =
    side === 'dr' ? 'text-emerald-600' : side === 'cr' ? 'text-rose-600' : '';
  return (
    <span className={`ui-money tabular-nums font-mono ${sideColor} ${className}`.trim()}>
      {currency} {formatted}
      {side ? ` ${side.toUpperCase()}` : ''}
    </span>
  );
};

export interface MoneyInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  label?: string;
  value: string;
  onChange: (minorUnits: string) => void;
  currency?: string;
  decimals?: number;
  error?: string;
}

export const MoneyInput: React.FC<MoneyInputProps> = ({
  label,
  value,
  onChange,
  currency = 'INR',
  decimals = decimalsForCurrency(currency),
  error,
  className = '',
  ...props
}) => {
  const generatedId = React.useId();
  const inputId = props.id ?? generatedId;
  const errorId = `${inputId}-error`;
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState<string>('');
  const formattedProp = formatMinorUnits(value, 'en-US', decimals).replace(/,/g, '');

  return (
    <div className="ui-field">
      {label && <label htmlFor={inputId} className="ui-field__label">{label}</label>}
      <div className="ui-input-group flex items-center gap-2">
        <span className="ui-input-prefix text-xs font-medium opacity-70 shrink-0" aria-hidden="true">{currency}</span>
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          value={editing ? draft : formattedProp}
          onFocus={() => {
            setDraft(formattedProp);
            setEditing(true);
          }}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            setEditing(false);
            onChange(parseMajorToMinor(draft, decimals));
          }}
          className={`ui-input flex-1 min-w-0 tabular-nums text-end ${error ? 'ui-input--error' : ''} ${className}`.trim()}
          {...props}
        />
      </div>
      {error && <span id={errorId} role="alert" className="ui-field__error">{error}</span>}
    </div>
  );
};
