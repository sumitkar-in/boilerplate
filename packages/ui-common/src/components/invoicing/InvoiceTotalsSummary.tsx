import React from 'react';
import { Card } from '../FeedbackContainers';
import { Checkbox, Input, Select } from '../FormControls';
import { MoneyDisplay } from '../Money';
import { Switch } from '../Switch';

export interface InvoiceTotalsSummaryProps {
  currency?: string;
  taxableMinor: string;
  taxMinor: string;
  roundOffMinor: string;
  totalMinor: string;
  roundOff: boolean;
  extraDiscountType: 'pct' | 'flat';
  extraDiscountValue: string;
  signatureId: string;
  signatureOptions: Array<{ value: string; label: string }>;
  markFullyPaid: boolean;
  paymentNote: string;
  paymentAmount: string;
  paymentMode: string;
  paymentModeOptions: Array<{ value: string; label: string }>;
  bankId: string;
  bankOptions: Array<{ value: string; label: string }>;
  rcmEnabled?: boolean;
  onToggleRcm?: () => void;
  onAddTds?: () => void;
  onAddTcs?: () => void;
  onExtraDiscountTypeChange: (type: 'pct' | 'flat') => void;
  onExtraDiscountValueChange: (val: string) => void;
  onRoundOffChange: (checked: boolean) => void;
  onSignatureChange: (id: string) => void;
  onMarkFullyPaidChange: (checked: boolean) => void;
  onPaymentNoteChange: (val: string) => void;
  onPaymentAmountChange: (val: string) => void;
  onPaymentModeChange: (val: string) => void;
  onBankChange: (val: string) => void;
}

export const InvoiceTotalsSummary: React.FC<InvoiceTotalsSummaryProps> = ({
  currency = 'INR',
  taxableMinor,
  taxMinor,
  roundOffMinor,
  totalMinor,
  roundOff,
  extraDiscountType,
  extraDiscountValue,
  signatureId,
  signatureOptions,
  markFullyPaid,
  paymentNote,
  paymentAmount,
  paymentMode,
  paymentModeOptions,
  bankId,
  bankOptions,
  rcmEnabled = false,
  onToggleRcm,
  onAddTds,
  onAddTcs,
  onExtraDiscountTypeChange,
  onExtraDiscountValueChange,
  onRoundOffChange,
  onSignatureChange,
  onMarkFullyPaidChange,
  onPaymentNoteChange,
  onPaymentAmountChange,
  onPaymentModeChange,
  onBankChange,
}) => (
  <div className="flex flex-col gap-3">
    <Card>
      <div className="flex flex-col gap-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          {onToggleRcm && (
            <button
              type="button"
              aria-pressed={rcmEnabled}
              onClick={onToggleRcm}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                rcmEnabled
                  ? 'border-[var(--accent)] bg-[var(--accent-bg)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)]'
              }`}
            >
              RCM
            </button>
          )}
          {onAddTds && (
            <button
              type="button"
              onClick={onAddTds}
              className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-1 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
            >
              + TDS
            </button>
          )}
          {onAddTcs && (
            <button
              type="button"
              onClick={onAddTcs}
              className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-1 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
            >
              + TCS
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 [&_.ui-field]:mb-0!">
          <span className="text-[var(--text-muted)]">Extra Discount</span>
          <div className="flex items-center gap-1.5">
            <div className="w-16">
              <Select
                aria-label="Extra discount unit"
                value={extraDiscountType}
                options={[
                  { value: 'pct', label: '%' },
                  { value: 'flat', label: currency },
                ]}
                onChange={(e) => onExtraDiscountTypeChange(e.target.value as 'pct' | 'flat')}
              />
            </div>
            <div className="w-24">
              <Input
                aria-label="Extra discount value"
                type="number"
                value={extraDiscountValue}
                onChange={(e) => onExtraDiscountValueChange(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>Taxable Amount</span>
          <MoneyDisplay minorUnits={taxableMinor} currency={currency} />
        </div>
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>Total Tax</span>
          <MoneyDisplay minorUnits={taxMinor} currency={currency} />
        </div>
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="text-[var(--text-muted)]">Round Off</span>
            <Switch checked={roundOff} onChange={onRoundOffChange} ariaLabel="Round off total" />
          </div>
          <MoneyDisplay minorUnits={roundOffMinor} currency={currency} />
        </div>

        <div className="flex items-center justify-between rounded-md bg-[var(--accent-bg)] px-3 py-2 text-base font-semibold text-[var(--text-h)]">
          <span>Total Amount</span>
          <MoneyDisplay minorUnits={totalMinor} currency={currency} />
        </div>

        <div className="flex items-center justify-between gap-3 pt-1 [&_.ui-field]:mb-0!">
          <span className="text-xs text-[var(--text-muted)]">Signature</span>
          <div className="w-48">
            <Select
              aria-label="Signature"
              value={signatureId}
              options={signatureOptions}
              onChange={(e) => onSignatureChange(e.target.value)}
            />
          </div>
        </div>
      </div>
    </Card>

    <Card
      title="Payment"
      actions={
        <Checkbox
          label="Mark as fully paid"
          checked={markFullyPaid}
          onChange={(e) => onMarkFullyPaidChange(e.target.checked)}
        />
      }
    >
      <div className="flex flex-col gap-2.5 [&_.ui-field]:mb-0!">
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_100px_110px] gap-2">
          <Input
            aria-label="Payment reference"
            value={paymentNote}
            placeholder="Advance received, UTR number etc…"
            onChange={(e) => onPaymentNoteChange(e.target.value)}
          />
          <Input
            aria-label="Payment amount"
            type="number"
            value={paymentAmount}
            onChange={(e) => onPaymentAmountChange(e.target.value)}
          />
          <Select
            aria-label="Payment mode"
            value={paymentMode}
            options={paymentModeOptions}
            onChange={(e) => onPaymentModeChange(e.target.value)}
          />
        </div>
        <div className="w-64 max-w-full">
          <Select
            aria-label="Settlement bank"
            value={bankId}
            options={bankOptions}
            onChange={(e) => onBankChange(e.target.value)}
          />
        </div>
      </div>
    </Card>
  </div>
);
