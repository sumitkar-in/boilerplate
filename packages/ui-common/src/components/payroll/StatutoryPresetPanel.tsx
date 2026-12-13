import React from 'react';
import { Card } from "../FeedbackContainers";
import { Checkbox } from "../FormControls";
import { DateInput } from "../DateControls";

export type StatutoryCode = 'pf' | 'esi' | 'pt' | 'lwf' | 'gratuity' | 'bonus';

export interface StatutorySetting {
  code: StatutoryCode;
  label: string;
  enabled: boolean;
  effectiveFrom: string;
}

export interface StatutoryPresetPanelProps {
  settings: StatutorySetting[];
  onChange: (settings: StatutorySetting[]) => void;
}

export const StatutoryPresetPanel: React.FC<StatutoryPresetPanelProps> = ({
  settings,
  onChange,
}) => {

  return (
    <Card title={'Statutory presets'}>
      <div className="flex flex-col gap-3">
        {settings.map((item, idx) => (
          <div
            key={item.code}
            className="flex flex-wrap items-center justify-between gap-3 py-1.5 border-b border-[var(--border)] last:border-b-0"
          >
            <Checkbox
              label={item.label}
              checked={item.enabled}
              onChange={(e) => {
                const next = [...settings];
                next[idx] = { ...item, enabled: e.target.checked };
                onChange(next);
              }}
            />
            {item.enabled && (
              <DateInput
                value={item.effectiveFrom}
                onChange={(effectiveFrom) => {
                  const next = [...settings];
                  next[idx] = { ...item, effectiveFrom };
                  onChange(next);
                }}
              />
            )}
          </div>
        ))}
      </div>
    </Card>
  );
};
