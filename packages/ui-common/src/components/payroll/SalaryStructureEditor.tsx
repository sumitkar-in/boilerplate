import React from 'react';
import { Scale } from 'lucide-react';
import { Button } from "../Button";
import { Card } from "../FeedbackContainers";
import { MoneyDisplay, MoneyInput } from "../Money";
import { StatusPill } from "../StatusIndicators";

export interface SalaryComponentLine {
  id: string;
  name: string;
  kind: 'basic' | 'allowance' | 'deduction';
  amountMinor: string;
}

export interface SalaryStructureEditorProps {
  ctcMinor: string;
  lines: SalaryComponentLine[];
  currency?: string;
  onChange: (lines: SalaryComponentLine[]) => void;
  onAutoBalance?: () => void;
}

export const SalaryStructureEditor: React.FC<SalaryStructureEditorProps> = ({
  ctcMinor,
  lines,
  currency = 'INR',
  onChange,
  onAutoBalance,
}) => {
  const totalMinor = lines.reduce((acc, l) => acc + BigInt(l.amountMinor || '0'), 0n);
  const ctc = BigInt(ctcMinor || '0');
  const basicMinor = lines
    .filter((l) => l.kind === 'basic')
    .reduce((acc, l) => acc + BigInt(l.amountMinor || '0'), 0n);
  const wageRuleOk = ctc > 0n && basicMinor * 100n >= ctc * 50n;

  return (
    <Card
      title={'Salary structure'}
      actions={
        <div className="flex items-center gap-2">
          <StatusPill
            label={
              wageRuleOk
                ? 'Wage rule OK (>=50%)'
                : 'Basic < 50% of CTC'
            }
            tone={wageRuleOk ? 'success' : 'warning'}
          />
          {onAutoBalance && (
            <Button size="sm" variant="outline" icon={<Scale className="w-3.5 h-3.5" />} onClick={onAutoBalance}>
              {'Auto-balance'}
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-2">
        {lines.map((line, idx) => (
          <div key={line.id} className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
            <span className="text-sm font-medium">{line.name}</span>
            <span className="text-xs uppercase opacity-65">{line.kind}</span>
            <MoneyInput
              value={line.amountMinor}
              currency={currency}
              onChange={(amountMinor) => {
                const next = [...lines];
                next[idx] = { ...line, amountMinor };
                onChange(next);
              }}
            />
          </div>
        ))}
        <div className="flex justify-between pt-2 border-t border-[var(--border)] text-xs">
          <span>
            {'Allocated'}:{' '}
            <MoneyDisplay minorUnits={totalMinor.toString()} currency={currency} />
          </span>
          <span>
            {'Target CTC'}:{' '}
            <MoneyDisplay minorUnits={ctcMinor} currency={currency} />
          </span>
        </div>
      </div>
    </Card>
  );
};
