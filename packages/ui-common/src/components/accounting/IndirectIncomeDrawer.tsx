import React, { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { Button } from '../Button';
import { DateInput } from '../DateControls';
import { Drawer } from '../Drawer';
import { FileUpload } from '../FileUpload';
import { Input, SearchableSelect, Textarea } from '../FormControls';
import { MoneyDisplay, MoneyInput } from '../Money';
import { Tabs } from '../NavigationLayout';

export interface IndirectIncomeValue {
  amountMinor: string;
  date: string;
  multiCurrency: boolean;
  currency: string;
  conversionRate: string;
  categoryId: string;
  notes: string;
  attachment: File | null;
}

export interface IndirectIncomeDrawerProps {
  isOpen: boolean;
  title?: string;
  baseCurrency?: string;
  value: IndirectIncomeValue;
  currencyOptions: Array<{ value: string; label: string }>;
  categoryOptions: Array<{ value: string; label: string }>;
  isSubmitting?: boolean;
  onChange: (next: IndirectIncomeValue) => void;
  onClose: () => void;
  onSubmit: () => void;
}

export const IndirectIncomeDrawer: React.FC<IndirectIncomeDrawerProps> = ({
  isOpen,
  title = 'Indirect Income',
  baseCurrency = 'INR',
  value,
  currencyOptions,
  categoryOptions,
  isSubmitting = false,
  onChange,
  onClose,
  onSubmit,
}) => {
  const [tab, setTab] = useState('basic');
  const activeCurrency = value.multiCurrency ? value.currency || baseCurrency : baseCurrency;
  const rate = Number(value.conversionRate) || 1;
  const convertedMinor = String(Math.round((Number(value.amountMinor) || 0) * rate));

  return (
    <Drawer isOpen={isOpen} onClose={onClose} title={title} width="600px">
      <div className="flex h-full flex-col gap-4 [&_.ui-field]:mb-0">
        <Tabs
          items={[{ id: 'basic', label: 'Basic Details' }]}
          activeId={tab}
          onChange={setTab}
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={value.multiCurrency}
            onClick={() => onChange({ ...value, multiCurrency: !value.multiCurrency })}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
              value.multiCurrency
                ? 'border-[var(--accent)] bg-[var(--accent-bg)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)] hover:text-[var(--text-h)]'
            }`}
          >
            {value.multiCurrency ? <Check size={12} aria-hidden="true" /> : <Plus size={12} aria-hidden="true" />}
            Multi Currency
          </button>
        </div>

        <div className="flex flex-col gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] p-4">
          <div className="flex flex-col gap-1">
            <MoneyInput
              label="Income Amount"
              value={value.amountMinor}
              currency={activeCurrency}
              onChange={(amountMinor) => onChange({ ...value, amountMinor })}
              required
            />
            {value.multiCurrency && (
              <div className="text-xs text-[var(--text-muted)]">
                <MoneyDisplay minorUnits={convertedMinor} currency={baseCurrency} />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DateInput
              label="Income Date"
              value={value.date}
              onChange={(date) => onChange({ ...value, date })}
            />
            {value.multiCurrency ? (
              <SearchableSelect
                label="Currency"
                value={value.currency}
                options={currencyOptions}
                onValueChange={(currency) => onChange({ ...value, currency })}
              />
            ) : (
              <SearchableSelect
                label="Category"
                value={value.categoryId}
                options={categoryOptions}
                onValueChange={(categoryId) => onChange({ ...value, categoryId })}
              />
            )}
          </div>

          {value.multiCurrency && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label={`Conversion Rate (1 ${activeCurrency} → ${baseCurrency})`}
                value={value.conversionRate}
                onChange={(e) => onChange({ ...value, conversionRate: e.target.value })}
              />
              <SearchableSelect
                label="Category"
                value={value.categoryId}
                options={categoryOptions}
                onValueChange={(categoryId) => onChange({ ...value, categoryId })}
              />
            </div>
          )}

          <Textarea
            label="Notes"
            rows={2}
            value={value.notes}
            placeholder="Notes"
            onChange={(e) => onChange({ ...value, notes: e.target.value })}
          />

          <FileUpload
            label="Attachments"
            selectedFile={value.attachment}
            dropLabel="Click or drag files to attach (PDF, PNG, JPEG, Excel up to 25 MB)"
            onFileSelect={(attachment) => onChange({ ...value, attachment })}
          />
        </div>

        <div className="mt-auto flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={isSubmitting || !value.amountMinor}
            onClick={onSubmit}
          >
            {isSubmitting ? 'Saving...' : 'Add Income'}
          </Button>
        </div>
      </div>
    </Drawer>
  );
};
