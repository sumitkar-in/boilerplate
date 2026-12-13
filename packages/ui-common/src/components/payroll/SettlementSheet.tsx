import React from 'react';
import { Button } from "../Button";
import { Card } from "../FeedbackContainers";
import { MoneyDisplay } from "../Money";

export interface SettlementLine {
  id: string;
  label: string;
  kind: 'earning' | 'deduction';
  amountMinor: string;
}

export interface SettlementSheetProps {
  employeeName: string;
  lastWorkingDay: string;
  lines: SettlementLine[];
  netSettlementMinor: string;
  currency?: string;
  onFinalize?: () => void;
}

export const SettlementSheet: React.FC<SettlementSheetProps> = ({
  employeeName,
  lastWorkingDay,
  lines,
  netSettlementMinor,
  currency = 'INR',
  onFinalize,
}) => {

  return (
    <Card
      title={`Full & final settlement: ${employeeName}`}
      subtitle={`Last working day: ${lastWorkingDay}`}
      actions={
        onFinalize && (
          <Button size="sm" onClick={onFinalize}>
            {'Finalize'}
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-2">
        {lines.map((line) => (
          <div key={line.id} className="flex items-center justify-between text-sm py-1 border-b border-[var(--border)]">
            <span>{line.label}</span>
            <MoneyDisplay
              minorUnits={line.amountMinor}
              currency={currency}
              side={line.kind === 'earning' ? 'dr' : 'cr'}
            />
          </div>
        ))}
        <div className="flex items-center justify-between pt-2 font-semibold text-sm">
          <span>{'Net payable'}</span>
          <MoneyDisplay minorUnits={netSettlementMinor} currency={currency} />
        </div>
      </div>
    </Card>
  );
};
