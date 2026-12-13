import React from 'react';
import { Card } from "../FeedbackContainers";
import { MoneyDisplay } from "../Money";
import { StatCard } from "../StatusIndicators";
import { Stepper, type StepItem } from "../NavigationLayout";

export interface PayrollRunDashboardProps {
  runLabel: string;
  stages: StepItem[];
  currentStageIndex: number;
  processedCount: number;
  totalCount: number;
  grossTotalMinor: string;
  varianceMinor: string;
  currency?: string;
}

export const PayrollRunDashboard: React.FC<PayrollRunDashboardProps> = ({
  runLabel,
  stages,
  currentStageIndex,
  processedCount,
  totalCount,
  grossTotalMinor,
  varianceMinor,
  currency = 'INR',
}) => {
  const pct = totalCount > 0 ? Math.round((processedCount / totalCount) * 100) : 0;

  return (
    <Card title={runLabel}>
      <div className="flex flex-col gap-4">
        <Stepper steps={stages} currentIndex={currentStageIndex} />
        <div className="w-full h-2 rounded bg-[var(--border)] overflow-hidden">
          <div
            className="h-full bg-[var(--accent,#0ea5e9)] transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StatCard
            label={'Processed'}
            value={`${processedCount} / ${totalCount}`}
          />
          <StatCard
            label={'Gross payout'}
            value={<MoneyDisplay minorUnits={grossTotalMinor} currency={currency} />}
          />
          <StatCard
            label={'Variance vs prev'}
            value={<MoneyDisplay minorUnits={varianceMinor} currency={currency} />}
          />
        </div>
      </div>
    </Card>
  );
};
