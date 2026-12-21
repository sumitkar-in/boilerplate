import React from 'react';
import { Textarea } from '../FormControls';

export const DEFAULT_NARRATION_PRESETS: Record<string, string[]> = {
  payment: [
    'Paid against supplier invoice',
    'Advance payment to vendor',
    'Monthly rent & utilities payment',
    'Salary & contractor payout',
    'Statutory tax / GST remittance',
    'TDS deposit to government',
    'Cloud & software subscription renewal',
    'Security deposit paid',
    'Reimbursement of employee expenses',
    'Bank charges & processing fees',
  ],
  receipt: [
    'Received against customer invoice',
    'Advance received from customer',
    'Retainer fee received',
    'Refund / credit note settlement',
    'Security deposit received',
    'Interest / dividend income received',
    'Milestone payment received',
    'Part payment received against bill',
  ],
  contra: [
    'Cash deposited into bank account',
    'Cash withdrawn from bank account',
    'Inter-bank funds transfer',
    'Petty cash replenishment',
    'Fixed deposit transfer',
  ],
  journal: [
    'Month-end accrual adjustment',
    'Depreciation entry',
    'Prepaid expense amortisation',
    'TDS / tax provision entry',
    'Year-end closing adjustment',
    'Bad debt write-off',
    'Foreign exchange revaluation',
    'Inter-branch adjustment',
  ],
  sales: [
    'Monthly SaaS subscription & support',
    'Consulting & implementation services',
    'Annual license renewal',
    'Custom development milestone',
    'Training & onboarding package',
    'Support & maintenance retainer',
  ],
  sales_return: [
    'Customer return — damaged goods',
    'Customer return — wrong item delivered',
    'Customer return — excess quantity',
    'Sales return & credit note',
    'Defective item returned to stock',
  ],
  purchase: [
    'Cloud infrastructure & hosting',
    'Software licenses & subscriptions',
    'Vendor supply & services bill',
    'IT hardware & equipment purchase',
    'Professional & legal advisory fees',
    'Marketing & agency services',
  ],
  purchase_return: [
    'Returned to vendor — damaged goods',
    'Returned to vendor — wrong item received',
    'Returned to vendor — excess quantity',
    'Purchase return & debit note',
    'Defective batch returned to supplier',
  ],
  expense: [
    'Office supplies & stationery',
    'Travel & conveyance reimbursement',
    'Team meals & client hospitality',
    'Internet & telecom utilities',
    'Electricity & facility maintenance',
    'Courier & logistics charges',
    'Software & SaaS tools',
  ],
};

export interface NarrationFieldProps {
  label?: string;
  value: string;
  rows?: number;
  kind?: string;
  presets?: string[];
  onChange: (value: string) => void;
}

export const NarrationField: React.FC<NarrationFieldProps> = ({
  label = 'Narration',
  value,
  rows = 2,
  kind,
  presets,
  onChange,
}) => {
  const options: string[] =
    presets ??
    (kind ? DEFAULT_NARRATION_PRESETS[kind] : undefined) ?? [
      ...DEFAULT_NARRATION_PRESETS.payment,
      ...DEFAULT_NARRATION_PRESETS.receipt,
    ];

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-[var(--text-muted)]">Predefined narrations</span>
        <div className="flex flex-wrap gap-1.5">
          {options.map((text) => {
            const active = value === text;
            return (
              <button
                key={text}
                type="button"
                aria-pressed={active}
                onClick={() => onChange(text)}
                className={`rounded-full border px-2.5 py-1 text-xs transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-bg)] text-[var(--accent)] font-medium'
                    : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] hover:border-[var(--accent)]'
                }`}
              >
                {text}
              </button>
            );
          })}
        </div>
      </div>

      <div className="[&_.ui-field]:mb-0!">
        <Textarea
          label={label}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  );
};
