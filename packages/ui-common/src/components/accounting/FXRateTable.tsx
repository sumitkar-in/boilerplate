import React from 'react';
import { Card } from "../FeedbackContainers";

export interface FXRateRow {
  id: string;
  effectiveDate: string;
  baseCurrency: string;
  quoteCurrency: string;
  rate: string;
}

export interface FXRateTableProps {
  rows: FXRateRow[];
}

export const FXRateTable: React.FC<FXRateTableProps> = ({ rows }) => {

  return (
    <Card title={'Exchange rates'}>
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="border-b border-[var(--border)] text-xs uppercase opacity-70">
            <th className="py-2 px-2 text-start">{'Date'}</th>
            <th className="py-2 px-2 text-start">{'Pair'}</th>
            <th className="py-2 px-2 text-end">{'Rate'}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-[var(--border)]">
              <td className="py-2 px-2">{row.effectiveDate}</td>
              <td className="py-2 px-2 font-mono text-xs">
                {row.baseCurrency}/{row.quoteCurrency}
              </td>
              <td className="py-2 px-2 text-end font-mono tabular-nums">{row.rate}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
};
