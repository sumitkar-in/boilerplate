import React from 'react';
import { Button } from '../Button';
import { Card } from '../FeedbackContainers';
import { Input, SearchableSelect, Select, Textarea } from '../FormControls';
import { MoneyDisplay } from '../Money';
import { StatusPill } from '../StatusIndicators';
import { DocumentItemsTable, type DocumentLineItem } from './DocumentItemsTable';

export interface PurchaseEntryOption {
  value: string;
  label: string;
}

export interface PurchaseEntryValue {
  vendorId: string;
  billNo: string;
  billDate: string;
  dueDate: string;
  paidMode: 'credit' | 'now';
  paidFromLedgerId: string;
  narration: string;
  items: DocumentLineItem[];
}

export interface PurchaseEntryPanelProps {
  value: PurchaseEntryValue;
  currency: string;
  vendorOptions: PurchaseEntryOption[];
  paidFromOptions: PurchaseEntryOption[];
  ledgerOptions: PurchaseEntryOption[];
  totalMinor: string;
  statusLabel?: string;
  canWrite?: boolean;
  saving?: boolean;
  onChange: (next: PurchaseEntryValue) => void;
  onAddItem: () => void;
  onReset?: () => void;
  onSubmit: () => void;
}

export const PurchaseEntryPanel: React.FC<PurchaseEntryPanelProps> = ({
  value,
  currency,
  vendorOptions,
  paidFromOptions,
  ledgerOptions,
  totalMinor,
  statusLabel = 'Draft',
  canWrite = true,
  saving = false,
  onChange,
  onAddItem,
  onReset,
  onSubmit,
}) => {
  const patch = (partial: Partial<PurchaseEntryValue>) => onChange({ ...value, ...partial });
  const ready =
    Boolean(value.vendorId) &&
    Boolean(value.billDate) &&
    value.items.length > 0 &&
    value.items.every((it) => Boolean(it.ledgerId) && BigInt(it.amountMinor || '0') > 0n) &&
    (value.paidMode === 'credit' || Boolean(value.paidFromLedgerId));

  return (
    <Card
      title="Purchase Entry"
      actions={<StatusPill label={statusLabel} tone="neutral" dot={false} />}
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <SearchableSelect
            label="Vendor"
            value={value.vendorId}
            options={vendorOptions}
            placeholder="Select vendor"
            searchPlaceholder="Search vendors…"
            onValueChange={(vendorId) => patch({ vendorId })}
          />
          <Input
            label="Vendor bill no."
            value={value.billNo}
            maxLength={64}
            placeholder="BILL-2026-001"
            onChange={(e) => patch({ billNo: e.target.value })}
          />
          <Select
            label="Payment"
            value={value.paidMode}
            options={[
              { value: 'credit', label: 'On credit (Payable)' },
              { value: 'now', label: 'Paid now' },
            ]}
            onChange={(e) => patch({ paidMode: e.target.value as 'credit' | 'now' })}
          />
          <Input
            type="date"
            label="Bill date"
            value={value.billDate}
            onChange={(e) => patch({ billDate: e.target.value })}
          />
          <Input
            type="date"
            label="Due date"
            value={value.dueDate}
            onChange={(e) => patch({ dueDate: e.target.value })}
          />
          {value.paidMode === 'now' && (
            <SearchableSelect
              label="Paid from"
              value={value.paidFromLedgerId}
              options={paidFromOptions}
              placeholder="Select cash/bank ledger"
              searchPlaceholder="Search ledgers…"
              onValueChange={(paidFromLedgerId) => patch({ paidFromLedgerId })}
            />
          )}
        </div>

        <DocumentItemsTable
          items={value.items}
          onChange={(items) => patch({ items })}
          onAddItem={onAddItem}
          ledgerOptions={ledgerOptions}
          currency={currency}
          ledgerLabel="Expense / Asset ledger"
        />

        <Textarea
          rows={2}
          label="Narration"
          value={value.narration}
          placeholder="Optional purchase notes…"
          onChange={(e) => patch({ narration: e.target.value })}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
          <span className="text-sm text-[var(--text-muted)]">
            Total{' '}
            <strong className="text-[var(--text-h)]">
              <MoneyDisplay minorUnits={totalMinor} currency={currency} />
            </strong>
          </span>
          <div className="flex items-center gap-2">
            {onReset && (
              <Button variant="ghost" disabled={saving} onClick={onReset}>
                Reset
              </Button>
            )}
            <Button
              variant="primary"
              disabled={!canWrite || !ready || saving}
              onClick={onSubmit}
            >
              {saving ? 'Posting…' : 'Post purchase'}
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
};
