import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from "../Button";
import { Card } from "../FeedbackContainers";
import { Input, Select } from "../FormControls";
import { MoneyDisplay, MoneyInput } from "../Money";
import { StatusPill } from "../StatusIndicators";

export interface VoucherLine {
  id: string;
  accountId: string;
  side: 'dr' | 'cr';
  amountMinor: string;
  narration?: string;
}

export interface VoucherEntryGridProps {
  accounts: Array<{ value: string; label: string }>;
  lines: VoucherLine[];
  currency?: string;
  onChange: (lines: VoucherLine[]) => void;
}

export const VoucherEntryGrid: React.FC<VoucherEntryGridProps> = ({
  accounts,
  lines,
  currency = 'INR',
  onChange,
}) => {
  const totalDr = lines
    .filter((l) => l.side === 'dr')
    .reduce((acc, l) => acc + BigInt(l.amountMinor || '0'), 0n);
  const totalCr = lines
    .filter((l) => l.side === 'cr')
    .reduce((acc, l) => acc + BigInt(l.amountMinor || '0'), 0n);
  const balanced = totalDr === totalCr && totalDr > 0n;

  const addLine = () =>
    onChange([
      ...lines,
      { id: `line-${Date.now()}`, accountId: accounts[0]?.value ?? '', side: 'dr', amountMinor: '0' },
    ]);

  return (
    <Card
      title={'Voucher lines'}
      actions={
        <div className="flex items-center gap-2">
          <StatusPill
            label={
              balanced
                ? 'Balanced'
                : 'Unbalanced'
            }
            tone={balanced ? 'success' : 'warning'}
          />
          <Button size="sm" variant="outline" icon={<Plus className="w-3.5 h-3.5" />} onClick={addLine}>
            {'Add line'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-2">
        {lines.map((line, idx) => (
          <div key={line.id} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
            <div className="md:col-span-2">
              <Select
                value={line.side}
                options={[
                  { value: 'dr', label: 'Dr' },
                  { value: 'cr', label: 'Cr' },
                ]}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx] = { ...line, side: e.target.value as 'dr' | 'cr' };
                  onChange(next);
                }}
              />
            </div>
            <div className="md:col-span-4">
              <Select
                value={line.accountId}
                options={accounts}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx] = { ...line, accountId: e.target.value };
                  onChange(next);
                }}
              />
            </div>
            <div className="md:col-span-3">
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
            <div className="md:col-span-2">
              <Input
                value={line.narration ?? ''}
                placeholder={'Narration'}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx] = { ...line, narration: e.target.value };
                  onChange(next);
                }}
              />
            </div>
            <div className="md:col-span-1 flex justify-end">
              <Button size="sm" variant="ghost" onClick={() => onChange(lines.filter((l) => l.id !== line.id))}>
                <Trash2 className="w-3.5 h-3.5 text-rose-500" />
              </Button>
            </div>
          </div>
        ))}
        <div className="flex justify-end gap-6 pt-2 border-t border-[var(--border)] text-xs">
          <span>
            {'Total Dr'}:{' '}
            <MoneyDisplay minorUnits={totalDr.toString()} currency={currency} side="dr" />
          </span>
          <span>
            {'Total Cr'}:{' '}
            <MoneyDisplay minorUnits={totalCr.toString()} currency={currency} side="cr" />
          </span>
        </div>
      </div>
    </Card>
  );
};
