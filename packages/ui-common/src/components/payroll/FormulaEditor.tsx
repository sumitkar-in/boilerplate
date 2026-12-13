import React from 'react';
import { Card } from "../FeedbackContainers";
import { StatusPill } from "../StatusIndicators";
import { Textarea } from "../FormControls";

export interface FormulaEditorProps {
  label?: string;
  value: string;
  variables: string[];
  validationError?: string | null;
  onChange: (formula: string) => void;
}

export const FormulaEditor: React.FC<FormulaEditorProps> = ({
  label,
  value,
  variables,
  validationError = null,
  onChange,
}) => {

  return (
    <Card
      title={label ?? 'Formula'}
      actions={
        <StatusPill
          label={
            validationError
              ? 'Invalid'
              : 'Valid'
          }
          tone={validationError ? 'danger' : 'success'}
        />
      }
    >
      <div className="flex flex-col gap-2">
        <Textarea
          value={value}
          rows={3}
          className="font-mono text-xs"
          onChange={(e) => onChange(e.target.value)}
        />
        {validationError && <p className="text-xs text-rose-500">{validationError}</p>}
        <div className="flex flex-wrap gap-1.5">
          {variables.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => onChange(value ? `${value} ${v}` : v)}
              className="px-2 py-0.5 rounded text-xs font-mono border border-[var(--border)] hover:border-[var(--accent,#0ea5e9)]"
            >
              {v}
            </button>
          ))}
        </div>
      </div>
    </Card>
  );
};
