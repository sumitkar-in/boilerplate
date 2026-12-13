import React from 'react';
import { Info } from 'lucide-react';
import { Card } from "../FeedbackContainers";
import { MoneyDisplay } from "../Money";

export interface TaxComponentLine {
  id: string;
  name: string;
  rateBps: number;
  amountMinor: string;
  reason: string;
}

export interface TaxBreakdownProps {
  lines: TaxComponentLine[];
  totalTaxMinor: string;
  currency?: string;
}

export const TaxBreakdown: React.FC<TaxBreakdownProps> = ({
  lines,
  totalTaxMinor,
  currency = 'INR',
}) => {

  return (
    <Card
      title={'Tax breakdown'}
      actions={<MoneyDisplay minorUnits={totalTaxMinor} currency={currency} />}
    >
      <div className="flex flex-col gap-2">
        {lines.map((line) => (
          <div
            key={line.id}
            className="flex flex-col gap-0.5 py-1.5 border-b border-[var(--border)] last:border-b-0"
          >
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">
                {line.name} ({(line.rateBps / 100).toFixed(2)}%)
              </span>
              <MoneyDisplay minorUnits={line.amountMinor} currency={currency} />
            </div>
            <div className="flex items-center gap-1 text-xs opacity-70">
              <Info className="w-3 h-3 shrink-0" />
              <span>{line.reason}</span>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
};
