import React from 'react';
import { Card } from '../FeedbackContainers';
import { MoneyDisplay } from '../Money';
import { StatusPill } from '../StatusIndicators';

export interface LoanAdvanceCardProps {
  loanTitle: string;
  employeeName: string;
  principalMinor: string;
  emiMinor: string;
  remainingMinor: string;
  paidInstallments: number;
  totalInstallments: number;
  currency?: string;
}

export const LoanAdvanceCard: React.FC<LoanAdvanceCardProps> = ({
  loanTitle,
  employeeName,
  principalMinor,
  emiMinor,
  remainingMinor,
  paidInstallments,
  totalInstallments,
  currency = 'INR',
}) => {
  const pct = totalInstallments > 0 ? Math.round((paidInstallments / totalInstallments) * 100) : 0;
  return (
    <Card
      title={loanTitle}
      subtitle={employeeName}
      actions={<StatusPill label={`${paidInstallments}/${totalInstallments} EMIs`} tone="info" dot={false} />}
    >
      <div className="grid grid-cols-3 gap-3 text-sm">
        <div>
          <div className="text-xs text-[var(--text-muted)]">Principal</div>
          <div className="font-medium"><MoneyDisplay minorUnits={principalMinor} currency={currency} /></div>
        </div>
        <div>
          <div className="text-xs text-[var(--text-muted)]">Monthly EMI</div>
          <div className="font-medium"><MoneyDisplay minorUnits={emiMinor} currency={currency} /></div>
        </div>
        <div>
          <div className="text-xs text-[var(--text-muted)]">Remaining</div>
          <div className="font-semibold text-[var(--accent)]"><MoneyDisplay minorUnits={remainingMinor} currency={currency} /></div>
        </div>
      </div>
      <div className="w-full h-2 rounded-full bg-[var(--surface-soft)] overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${pct}%` }} />
      </div>
    </Card>
  );
};
