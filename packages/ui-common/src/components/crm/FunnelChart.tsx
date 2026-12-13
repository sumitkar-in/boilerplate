import React from 'react';
import { Card } from "../FeedbackContainers";
import { MoneyDisplay } from "../Money";

export interface FunnelStageMetric {
  id: string;
  label: string;
  count: number;
  valueMinor: string;
  currency?: string;
}

export interface FunnelChartProps {
  title?: string;
  stages: FunnelStageMetric[];
}

export const FunnelChart: React.FC<FunnelChartProps> = ({ title, stages }) => {
  const maxCount = Math.max(1, ...stages.map((s) => s.count));

  return (
    <Card title={title ?? 'Pipeline funnel'}>
      <div className="flex flex-col gap-2.5">
        {stages.map((stage) => {
          const pct = Math.round((stage.count / maxCount) * 100);
          return (
            <div key={stage.id} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">{stage.label}</span>
                <span className="opacity-75 flex items-center gap-2">
                  <span>{stage.count}</span>
                  <MoneyDisplay minorUnits={stage.valueMinor} currency={stage.currency} />
                </span>
              </div>
              <div className="w-full h-2.5 rounded bg-[var(--border)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent,#0ea5e9)] rounded transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
};
