import React from 'react';
import { Card } from "../FeedbackContainers";
import { MoneyDisplay } from "../Money";

export interface ReturnBoxItem {
  code: string;
  label: string;
  amountMinor: string;
}

export interface ReturnBoxesViewProps {
  title: string;
  boxes: ReturnBoxItem[];
  currency?: string;
  onDrillDown?: (box: ReturnBoxItem) => void;
}

export const ReturnBoxesView: React.FC<ReturnBoxesViewProps> = ({
  title,
  boxes,
  currency = 'INR',
  onDrillDown,
}) => {

  return (
    <Card
      title={title}
      subtitle={'Click a box to inspect entries'}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {boxes.map((box) => (
          <button
            key={box.code}
            type="button"
            onClick={() => onDrillDown?.(box)}
            className="text-start p-3 rounded border border-[var(--border)] hover:border-[var(--accent,#0ea5e9)] flex flex-col gap-1"
          >
            <span className="text-xs font-mono opacity-65">{box.code}</span>
            <span className="text-xs font-medium">{box.label}</span>
            <MoneyDisplay minorUnits={box.amountMinor} currency={currency} className="text-base font-semibold" />
          </button>
        ))}
      </div>
    </Card>
  );
};
