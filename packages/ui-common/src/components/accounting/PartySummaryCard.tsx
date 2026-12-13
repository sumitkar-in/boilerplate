import React from 'react';
import { Card } from '../FeedbackContainers';
import { MoneyDisplay } from '../Money';
import { StatusPill } from '../StatusIndicators';

export interface PartySummaryCardProps {
  name: string;
  code?: string;
  partyType: 'customer' | 'supplier' | 'both';
  taxId?: string;
  outstandingMinor: string;
  outstandingSide?: 'dr' | 'cr';
  creditLimitMinor?: string;
  currency?: string;
  onSelect?: () => void;
}

const TYPE_LABEL: Record<PartySummaryCardProps['partyType'], string> = {
  customer: 'Customer',
  supplier: 'Supplier',
  both: 'Customer & Supplier',
};

export const PartySummaryCard: React.FC<PartySummaryCardProps> = ({
  name,
  code,
  partyType,
  taxId,
  outstandingMinor,
  outstandingSide = 'dr',
  creditLimitMinor,
  currency = 'INR',
  onSelect,
}) => (
  <Card
    title={name}
    subtitle={code ? `Code: ${code}${taxId ? ` · Tax ID: ${taxId}` : ''}` : taxId ? `Tax ID: ${taxId}` : undefined}
    actions={<StatusPill label={TYPE_LABEL[partyType]} tone="info" dot={false} />}
  >
    <div className="flex flex-wrap items-center justify-between gap-4 text-sm">
      <div>
        <div className="text-xs text-[var(--text-muted)]">Outstanding</div>
        <div className="font-semibold">
          <MoneyDisplay minorUnits={outstandingMinor} currency={currency} side={outstandingSide} />
        </div>
      </div>
      {creditLimitMinor && (
        <div>
          <div className="text-xs text-[var(--text-muted)]">Credit Limit</div>
          <div className="font-medium">
            <MoneyDisplay minorUnits={creditLimitMinor} currency={currency} />
          </div>
        </div>
      )}
      {onSelect && (
        <button
          type="button"
          onClick={onSelect}
          className="text-xs font-medium text-[var(--accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded"
        >
          View ledger
        </button>
      )}
    </div>
  </Card>
);
