import React from 'react';
import { Card } from "../FeedbackContainers";

export interface LeaveBalanceItem {
  type: string;
  availableDays: string;
  usedDays: string;
  totalDays: string;
}

export interface LeaveBalanceCardProps {
  balances: LeaveBalanceItem[];
}

export const LeaveBalanceCard: React.FC<LeaveBalanceCardProps> = ({ balances }) => {

  return (
    <Card title={'Leave balances'}>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {balances.map((item) => (
          <div key={item.type} className="p-3 rounded border border-[var(--border)] flex flex-col gap-1">
            <span className="text-xs opacity-70">{item.type}</span>
            <span className="text-xl font-semibold tabular-nums">{item.availableDays}</span>
            <span className="text-[11px] opacity-60">
              {`${item.usedDays} used / ${item.totalDays} total`}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
};
