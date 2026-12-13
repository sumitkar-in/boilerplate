import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from "../Button";
import { Card } from "../FeedbackContainers";
import { MoneyInput } from "../Money";
import { StatusPill } from "../StatusIndicators";

export interface SlabRow {
  id: string;
  fromMinor: string;
  toMinor: string;
  amountMinor: string;
}

function detectSlabIssues(slabs: SlabRow[]): 'ok' | 'gap' | 'overlap' {
  const sorted = [...slabs].sort((a, b) => Number(BigInt(a.fromMinor || '0') - BigInt(b.fromMinor || '0')));
  for (let i = 1; i < sorted.length; i++) {
    const prevTo = BigInt(sorted[i - 1].toMinor || '0');
    const currFrom = BigInt(sorted[i].fromMinor || '0');
    if (currFrom <= prevTo) return 'overlap';
    if (currFrom > prevTo + 1n) return 'gap';
  }
  return 'ok';
}

export interface SlabTableEditorProps {
  title?: string;
  slabs: SlabRow[];
  currency?: string;
  onChange: (slabs: SlabRow[]) => void;
}

export const SlabTableEditor: React.FC<SlabTableEditorProps> = ({
  title,
  slabs,
  currency = 'INR',
  onChange,
}) => {
  const issue = detectSlabIssues(slabs);

  const addSlab = () =>
    onChange([...slabs, { id: `slab-${Date.now()}`, fromMinor: '0', toMinor: '0', amountMinor: '0' }]);

  return (
    <Card
      title={title ?? 'Slab table'}
      actions={
        <div className="flex items-center gap-2">
          <StatusPill
            label={issue === 'ok' ? 'Contiguous' : issue === 'gap' ? 'Gap detected' : 'Overlap detected'}
            tone={issue === 'ok' ? 'success' : 'danger'}
          />
          <Button size="sm" variant="outline" icon={<Plus className="w-3.5 h-3.5" />} onClick={addSlab}>
            {'Add slab'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-2">
        {slabs.map((slab, idx) => (
          <div key={slab.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
            <MoneyInput
              label={'From'}
              value={slab.fromMinor}
              currency={currency}
              onChange={(fromMinor) => {
                const next = [...slabs];
                next[idx] = { ...slab, fromMinor };
                onChange(next);
              }}
            />
            <MoneyInput
              label={'To'}
              value={slab.toMinor}
              currency={currency}
              onChange={(toMinor) => {
                const next = [...slabs];
                next[idx] = { ...slab, toMinor };
                onChange(next);
              }}
            />
            <MoneyInput
              label={'Tax / Rate'}
              value={slab.amountMinor}
              currency={currency}
              onChange={(amountMinor) => {
                const next = [...slabs];
                next[idx] = { ...slab, amountMinor };
                onChange(next);
              }}
            />
            <Button size="sm" variant="ghost" onClick={() => onChange(slabs.filter((s) => s.id !== slab.id))}>
              <Trash2 className="w-3.5 h-3.5 text-rose-500" />
            </Button>
          </div>
        ))}
      </div>
    </Card>
  );
};
