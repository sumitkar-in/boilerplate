import React from 'react';
import { Card } from "../FeedbackContainers";
import { MoneyDisplay } from "../Money";

export interface AgeingBucketRow {
  partyName: string;
  currentMinor: string;
  days30Minor: string;
  days60Minor: string;
  days90PlusMinor: string;
  totalMinor: string;
}

export interface AgeingBucketsProps {
  mode: 'receivable' | 'payable';
  rows: AgeingBucketRow[];
  currency?: string;
}

export const AgeingBuckets: React.FC<AgeingBucketsProps> = ({
  mode,
  rows,
  currency = 'INR',
}) => {

  return (
    <Card
      title={
        mode === 'receivable'
          ? 'Receivable ageing'
          : 'Payable ageing'
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-[var(--border)] text-xs uppercase opacity-70">
              <th className="py-2 px-2 text-start">{'Party'}</th>
              <th className="py-2 px-2 text-end">{'Current'}</th>
              <th className="py-2 px-2 text-end">1-30d</th>
              <th className="py-2 px-2 text-end">31-60d</th>
              <th className="py-2 px-2 text-end">60+d</th>
              <th className="py-2 px-2 text-end">{'Total'}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.partyName} className="border-b border-[var(--border)]">
                <td className="py-2 px-2 font-medium">{row.partyName}</td>
                <td className="py-2 px-2 text-end"><MoneyDisplay minorUnits={row.currentMinor} currency={currency} /></td>
                <td className="py-2 px-2 text-end"><MoneyDisplay minorUnits={row.days30Minor} currency={currency} /></td>
                <td className="py-2 px-2 text-end"><MoneyDisplay minorUnits={row.days60Minor} currency={currency} /></td>
                <td className="py-2 px-2 text-end"><MoneyDisplay minorUnits={row.days90PlusMinor} currency={currency} /></td>
                <td className="py-2 px-2 text-end font-semibold"><MoneyDisplay minorUnits={row.totalMinor} currency={currency} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
};
