import React, { useState } from 'react';
import { Check, Plus, Sparkles } from 'lucide-react';
import { Button } from '../Button';
import { DateInput } from '../DateControls';
import { Drawer } from '../Drawer';
import { FileUpload } from '../FileUpload';
import { Input, SearchableSelect, Textarea } from '../FormControls';
import { MoneyInput } from '../Money';
import { Tabs } from '../NavigationLayout';
import { Badge } from '../StatusIndicators';

export interface ExpenseEntryValue {
  withVendor: boolean;
  multiCurrency: boolean;
  vendorId: string;
  expenseDate: string;
  supplierInvoiceDate: string;
  supplierInvoiceNo: string;
  amountType: string;
  amountMinor: string;
  currency: string;
  conversionRate: string;
  notes: string;
  attachment: File | null;
}

export interface ExpenseEntryDrawerProps {
  isOpen: boolean;
  title?: string;
  baseCurrency?: string;
  value: ExpenseEntryValue;
  vendorOptions: Array<{ value: string; label: string }>;
  currencyOptions: Array<{ value: string; label: string }>;
  amountTypeOptions?: Array<{ value: string; label: string }>;
  isSubmitting?: boolean;
  onChange: (next: ExpenseEntryValue) => void;
  onAddVendor?: () => void;
  onUploadWithAi?: () => void;
  onClose: () => void;
  onSubmit: () => void;
}

const DEFAULT_AMOUNT_TYPES = [
  { value: 'total', label: 'Total Amount' },
  { value: 'taxable', label: 'Taxable Amount' },
];

export const ExpenseEntryDrawer: React.FC<ExpenseEntryDrawerProps> = ({
  isOpen,
  title = 'Expenses',
  baseCurrency = 'INR',
  value,
  vendorOptions,
  currencyOptions,
  amountTypeOptions = DEFAULT_AMOUNT_TYPES,
  isSubmitting = false,
  onChange,
  onAddVendor,
  onUploadWithAi,
  onClose,
  onSubmit,
}) => {
  const [tab, setTab] = useState('basic');
  const activeCurrency = value.multiCurrency ? value.currency || baseCurrency : baseCurrency;

  return (
    <Drawer isOpen={isOpen} onClose={onClose} title={title} width="620px">
      <div className="flex h-full flex-col gap-4 [&_.ui-field]:mb-0">
        <Tabs
          items={[{ id: 'basic', label: 'Basic Details' }]}
          activeId={tab}
          onChange={setTab}
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={value.withVendor}
              onClick={() => onChange({ ...value, withVendor: !value.withVendor })}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                value.withVendor
                  ? 'border-[var(--accent)] bg-[var(--accent-bg)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)] hover:text-[var(--text-h)]'
              }`}
            >
              {value.withVendor ? <Check size={12} aria-hidden="true" /> : <Plus size={12} aria-hidden="true" />}
              Create with vendor
            </button>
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
          {onUploadWithAi && (
            <Button type="button" variant="ghost" size="sm" onClick={onUploadWithAi}>
              <Sparkles size={14} aria-hidden="true" />
              Upload Expense with AI
              <Badge tone="info">BETA</Badge>
            </Button>
          )}
        </div>

        <div className="flex flex-col gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {value.withVendor && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-h)]">Select Vendor</span>
                  {onAddVendor && (
                    <button
                      type="button"
                      onClick={onAddVendor}
                      className="text-xs font-medium text-[var(--accent)] hover:underline"
                    >
                      + Add New Vendor
                    </button>
                  )}
                </div>
                <SearchableSelect
                  value={value.vendorId}
                  placeholder="Search vendors, company, GSTIN..."
                  options={vendorOptions}
                  onValueChange={(vendorId) => onChange({ ...value, vendorId })}
                />
              </div>
            )}
            <DateInput
              label="Expense Date"
              value={value.expenseDate}
              onChange={(expenseDate) => onChange({ ...value, expenseDate })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DateInput
              label="Supplier Invoice Date"
              value={value.supplierInvoiceDate}
              onChange={(supplierInvoiceDate) => onChange({ ...value, supplierInvoiceDate })}
            />
            <Input
              label="Supplier Invoice Serial No"
              placeholder="(Optional)"
              value={value.supplierInvoiceNo}
              onChange={(e) => onChange({ ...value, supplierInvoiceNo: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SearchableSelect
              label="Amount Type"
              value={value.amountType}
              options={amountTypeOptions}
              onValueChange={(amountType) => onChange({ ...value, amountType })}
            />
            <MoneyInput
              label="Amount"
              value={value.amountMinor}
              currency={activeCurrency}
              onChange={(amountMinor) => onChange({ ...value, amountMinor })}
            />
          </div>

          {value.multiCurrency && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <SearchableSelect
                label="Currency"
                value={value.currency}
                options={currencyOptions}
                onValueChange={(currency) => onChange({ ...value, currency })}
              />
              <Input
                label={`Conversion Rate (1 ${activeCurrency} → ${baseCurrency})`}
                value={value.conversionRate}
                onChange={(e) => onChange({ ...value, conversionRate: e.target.value })}
              />
            </div>
          )}

          <Textarea
            label="Notes"
            rows={2}
            placeholder="Notes"
            value={value.notes}
            onChange={(e) => onChange({ ...value, notes: e.target.value })}
          />

          <FileUpload
            label="Attachments"
            selectedFile={value.attachment}
            dropLabel="PDF, PNG, JPEG, Excel - up to 25 MB · Max 3 files"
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
            {isSubmitting ? 'Saving...' : 'Add Expense'}
          </Button>
        </div>
      </div>
    </Drawer>
  );
};
