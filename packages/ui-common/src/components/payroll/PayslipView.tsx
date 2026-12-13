import React from 'react';
import { Card } from "../FeedbackContainers";
import { MoneyDisplay } from "../Money";

export interface PayslipLine {
  label: string;
  currentMinor: string;
  ytdMinor: string;
}

export interface PayslipViewProps {
  employeeName: string;
  periodLabel: string;
  earnings: PayslipLine[];
  deductions: PayslipLine[];
  netPayMinor: string;
  currency?: string;
}

export const PayslipView: React.FC<PayslipViewProps> = ({
  employeeName,
  periodLabel,
  earnings,
  deductions,
  netPayMinor,
  currency = 'INR',
}) => {

  const renderSection = (title: string, rows: PayslipLine[]) => (
    <div className="flex flex-col gap-1">
      <h4 className="text-xs font-semibold uppercase opacity-70 pb-1 border-b border-[var(--border)]">{title}</h4>
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-3 text-xs py-1">
          <span>{r.label}</span>
          <span className="text-end"><MoneyDisplay minorUnits={r.currentMinor} currency={currency} /></span>
          <span className="text-end opacity-70"><MoneyDisplay minorUnits={r.ytdMinor} currency={currency} /></span>
        </div>
      ))}
    </div>
  );

  return (
    <Card
      title={employeeName}
      subtitle={periodLabel}
      actions={
        <div className="text-sm font-semibold">
          {'Net pay'}:{' '}
          <MoneyDisplay minorUnits={netPayMinor} currency={currency} />
        </div>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {renderSection('Earnings (Curr / YTD)', earnings)}
        {renderSection('Statutory & Deductions', deductions)}
      </div>
    </Card>
  );
};
