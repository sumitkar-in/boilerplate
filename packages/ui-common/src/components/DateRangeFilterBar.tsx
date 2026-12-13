import React, { useState, type ReactNode } from 'react';
import { Button } from './Button';
import { Input } from './FormControls';

export interface DateRangeValue {
  from?: string;
  to?: string;
}

export interface DateRangeFilterBarProps {
  onApply: (range: DateRangeValue) => void;
  fromLabel?: string;
  toLabel?: string;
  applyLabel?: string;
  initialFrom?: string;
  initialTo?: string;
  children?: ReactNode;
  className?: string;
}

export const DateRangeFilterBar: React.FC<DateRangeFilterBarProps> = ({
  onApply,
  fromLabel = 'From',
  toLabel = 'To',
  applyLabel = 'Apply',
  initialFrom = '',
  initialTo = '',
  children,
  className = '',
}) => {
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);

  return (
    <div className={`ui-form ui-form--inline ${className}`.trim()}>
      {children}
      <Input
        type="date"
        label={fromLabel}
        value={from}
        onChange={(e) => setFrom(e.target.value)}
      />
      <Input
        type="date"
        label={toLabel}
        value={to}
        onChange={(e) => setTo(e.target.value)}
      />
      <Button onClick={() => onApply({ from: from || undefined, to: to || undefined })}>
        {applyLabel}
      </Button>
    </div>
  );
};
