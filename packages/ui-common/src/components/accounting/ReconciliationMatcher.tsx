import React from 'react';
import { Link2, Sparkles } from 'lucide-react';
import { Button } from "../Button";
import { Card } from "../FeedbackContainers";
import { MoneyDisplay } from "../Money";
import { StatusPill } from "../StatusIndicators";

export interface ReconciliationItem {
  id: string;
  date: string;
  description: string;
  amountMinor: string;
  suggestedMatchId?: string;
  matched?: boolean;
}

export interface ReconciliationMatcherProps {
  bankLines: ReconciliationItem[];
  bookLines: ReconciliationItem[];
  currency?: string;
  onMatch: (bankId: string, bookId: string) => void;
}

export const ReconciliationMatcher: React.FC<ReconciliationMatcherProps> = ({
  bankLines,
  bookLines,
  currency = 'INR',
  onMatch,
}) => {
  const [selectedBank, setSelectedBank] = React.useState<string | null>(null);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Card title={'Bank statement'}>
        <div className="flex flex-col gap-2">
          {bankLines.map((line) => (
            <div
              key={line.id}
              role="button"
              tabIndex={0}
              aria-pressed={selectedBank === line.id}
              onClick={() => setSelectedBank(line.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedBank(line.id);
                }
              }}
              className={`p-2 rounded border text-xs flex items-center justify-between gap-2 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
                selectedBank === line.id ? 'border-[var(--accent,#0ea5e9)]' : 'border-[var(--border)]'
              }`}
            >
              <div>
                <div className="font-medium">{line.description}</div>
                <div className="opacity-65">{line.date}</div>
              </div>
              <div className="flex items-center gap-2">
                <MoneyDisplay minorUnits={line.amountMinor} currency={currency} />
                {line.matched ? (
                  <StatusPill label={'Matched'} tone="success" />
                ) : (
                  line.suggestedMatchId && (
                    <Button
                      size="sm"
                      variant="outline"
                      icon={<Sparkles className="w-3 h-3" />}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMatch(line.id, line.suggestedMatchId!);
                      }}
                    >
                      {'Match'}
                    </Button>
                  )
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>
      <Card title={'Book entries'}>
        <div className="flex flex-col gap-2">
          {bookLines.map((line) => (
            <div
              key={line.id}
              className="p-2 rounded border border-[var(--border)] text-xs flex items-center justify-between gap-2"
            >
              <div>
                <div className="font-medium">{line.description}</div>
                <div className="opacity-65">{line.date}</div>
              </div>
              <div className="flex items-center gap-2">
                <MoneyDisplay minorUnits={line.amountMinor} currency={currency} />
                {selectedBank && !line.matched && (
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<Link2 className="w-3 h-3" />}
                    onClick={() => {
                      onMatch(selectedBank, line.id);
                      setSelectedBank(null);
                    }}
                  >
                    {'Link'}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
