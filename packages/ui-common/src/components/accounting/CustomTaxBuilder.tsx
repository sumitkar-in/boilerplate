import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from "../Button";
import { Card } from "../FeedbackContainers";
import { Input, Select } from "../FormControls";

export interface CustomTaxRule {
  id: string;
  name: string;
  ratePercent: string;
  applyOn: 'subtotal' | 'compound';
}

export interface CustomTaxBuilderProps {
  rules: CustomTaxRule[];
  onChange: (rules: CustomTaxRule[]) => void;
}

export const CustomTaxBuilder: React.FC<CustomTaxBuilderProps> = ({ rules, onChange }) => {

  const addRule = () =>
    onChange([...rules, { id: `tax-${Date.now()}`, name: '', ratePercent: '0', applyOn: 'subtotal' }]);

  return (
    <Card
      title={'Custom tax rules'}
      actions={
        <Button size="sm" variant="outline" icon={<Plus className="w-3.5 h-3.5" />} onClick={addRule}>
          {'Add tax'}
        </Button>
      }
    >
      <div className="flex flex-col gap-2">
        {rules.map((rule, idx) => (
          <div key={rule.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
            <Input
              value={rule.name}
              placeholder={'Tax name'}
              onChange={(e) => {
                const next = [...rules];
                next[idx] = { ...rule, name: e.target.value };
                onChange(next);
              }}
            />
            <Input
              value={rule.ratePercent}
              placeholder="%"
              onChange={(e) => {
                const next = [...rules];
                next[idx] = { ...rule, ratePercent: e.target.value };
                onChange(next);
              }}
            />
            <Select
              value={rule.applyOn}
              options={[
                { value: 'subtotal', label: 'On subtotal' },
                { value: 'compound', label: 'Compound' },
              ]}
              onChange={(e) => {
                const next = [...rules];
                next[idx] = { ...rule, applyOn: e.target.value as 'subtotal' | 'compound' };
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
