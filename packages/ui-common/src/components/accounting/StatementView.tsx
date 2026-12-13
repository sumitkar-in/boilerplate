import React from 'react';
import { Card } from "../FeedbackContainers";
import { MoneyDisplay } from "../Money";

export interface StatementLine {
  id: string;
  label: string;
  amountMinor: string;
  level?: number;
  isTotal?: boolean;
}

export interface StatementSection {
  id: string;
  title: string;
  lines: StatementLine[];
}

export interface StatementViewProps {
  title: string;
  periodLabel?: string;
  sections: StatementSection[];
  currency?: string;
  onLineClick?: (line: StatementLine) => void;
}

export const StatementView: React.FC<StatementViewProps> = ({
  title,
  periodLabel,
  sections,
  currency = 'INR',
  onLineClick,
}) => {

  return (
    <Card
      title={title}
      subtitle={periodLabel ?? 'Financial statement'}
    >
      <div className="flex flex-col gap-4">
        {sections.map((section) => (
          <div key={section.id} className="flex flex-col gap-1">
            <h4 className="text-xs font-semibold uppercase opacity-70 pb-1 border-b border-[var(--border)]">
              {section.title}
            </h4>
            {section.lines.map((line) => (
              <div
                key={line.id}
                role={onLineClick ? 'button' : undefined}
                tabIndex={onLineClick ? 0 : undefined}
                onClick={() => onLineClick?.(line)}
                onKeyDown={(e) => {
                  if (onLineClick && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onLineClick(line);
                  }
                }}
                style={{ paddingInlineStart: `${(line.level ?? 0) * 16}px` }}
                className={`flex items-center justify-between py-1 text-sm ${
                  line.isTotal ? 'font-semibold border-t border-[var(--border)] pt-1.5' : ''
                } ${onLineClick ? 'cursor-pointer hover:opacity-80 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] rounded' : ''}`}
              >
                <span>{line.label}</span>
                <MoneyDisplay minorUnits={line.amountMinor} currency={currency} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </Card>
  );
};
