import React from 'react';
import { Card } from '../FeedbackContainers';
import { MoneyDisplay } from '../Money';
import { StatusPill } from '../StatusIndicators';

export interface ArrearsLine {
  id: string;
  componentName: string;
  months: number;
  deltaMinor: string;
}

export interface ArrearsSummaryCardProps {
  employeeName: string;
  effectiveFrom: string;
  totalArrearsMinor: string;
  lines: ArrearsLine[];
  currency?: string;
}

export const ArrearsSummaryCard: React.FC<ArrearsSummaryCardProps> = ({
  employeeName,
  effectiveFrom,
  totalArrearsMinor,
  lines,
  currency = 'INR',
}) => (
  <Card
    title={`Arrears · ${employeeName}`}
    subtitle={`Effective from ${effectiveFrom}`}
    actions={<StatusPill label="Revision Arrears" tone="warning" dot={false} />}
  >
    <ul className="flex flex-col gap-1.5 m-0 p-0 list-none text-sm">
      {lines.map((line) => (
        <li key={line.id} className="flex items-center justify-between">
          <span className="text-[var(--text-muted)]">{line.componentName} ({line.months} mo)</span>
          <MoneyDisplay minorUnits={line.deltaMinor} currency={currency} />
        </li>
      ))}
    </ul>
    <div className="flex items-center justify-between border-t border-[var(--border)] pt-2 font-semibold text-sm">
      <span>Total Arrears</span>
      <MoneyDisplay minorUnits={totalArrearsMinor} currency={currency} />
    </div>
  </Card>
);
