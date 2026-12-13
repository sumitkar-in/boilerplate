import React from 'react';
import { MoneyDisplay } from '../Money';

export interface DocumentSummaryItem {
  key: string;
  label: string;
  minorUnits: string;
  tone?: 'neutral' | 'success' | 'warning' | 'danger';
}

export interface DocumentSummaryStripProps {
  items: DocumentSummaryItem[];
  currency?: string;
}

const TONE_CLASSES: Record<NonNullable<DocumentSummaryItem['tone']>, string> = {
  neutral: 'bg-[var(--surface-soft)] text-[var(--text-h)] border-[var(--border)]',
  success: 'bg-[var(--success-bg)] text-[var(--success)] border-transparent',
  warning: 'bg-[var(--warning-bg)] text-[var(--warning)] border-transparent',
  danger: 'bg-[var(--danger-bg)] text-[var(--danger)] border-transparent',
};

export const DocumentSummaryStrip: React.FC<DocumentSummaryStripProps> = ({
  items,
  currency = 'INR',
}) => (
  <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5">
    {items.map((item) => (
      <div
        key={item.key}
        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${TONE_CLASSES[item.tone ?? 'neutral']}`}
      >
        <span>{item.label}</span>
        <strong className="font-semibold">
          <MoneyDisplay minorUnits={item.minorUnits} currency={currency} />
        </strong>
      </div>
    ))}
  </div>
);
