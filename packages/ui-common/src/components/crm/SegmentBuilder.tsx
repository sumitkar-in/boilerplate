import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from "../Button";
import { Card } from "../FeedbackContainers";
import { Input, Select } from "../FormControls";

export interface SegmentRule {
  id: string;
  field: string;
  operator: 'eq' | 'neq' | 'contains' | 'gt' | 'lt';
  value: string;
}

export interface SegmentBuilderProps {
  fields: Array<{ value: string; label: string }>;
  rules: SegmentRule[];
  onChange: (rules: SegmentRule[]) => void;
}

export const SegmentBuilder: React.FC<SegmentBuilderProps> = ({
  fields,
  rules,
  onChange,
}) => {

  const operators = [
    { value: 'eq', label: 'equals' },
    { value: 'neq', label: 'not equals' },
    { value: 'contains', label: 'contains' },
    { value: 'gt', label: 'greater than' },
    { value: 'lt', label: 'less than' },
  ];

  const addRule = () =>
    onChange([
      ...rules,
      { id: `rule-${Date.now()}`, field: fields[0]?.value ?? '', operator: 'eq', value: '' },
    ]);

  return (
    <Card
      title={'Audience segment'}
      actions={
        <Button size="sm" variant="outline" icon={<Plus className="w-3.5 h-3.5" />} onClick={addRule}>
          {'Add rule'}
        </Button>
      }
    >
      <div className="flex flex-col gap-2">
        {rules.map((rule, idx) => (
          <div key={rule.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
            <Select
              value={rule.field}
              options={fields}
              onChange={(e) => {
                const next = [...rules];
                next[idx] = { ...rule, field: e.target.value };
                onChange(next);
              }}
            />
            <Select
              value={rule.operator}
              options={operators}
              onChange={(e) => {
                const next = [...rules];
                next[idx] = { ...rule, operator: e.target.value as SegmentRule['operator'] };
                onChange(next);
              }}
            />
            <Input
              value={rule.value}
              placeholder={'Value'}
              onChange={(e) => {
                const next = [...rules];
                next[idx] = { ...rule, value: e.target.value };
                onChange(next);
              }}
            />
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onChange(rules.filter((r) => r.id !== rule.id))}
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-500" />
            </Button>
          </div>
        ))}
      </div>
    </Card>
  );
};
