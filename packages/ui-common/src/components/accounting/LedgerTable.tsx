import React from 'react';
import { Card } from "../FeedbackContainers";
import { MoneyDisplay } from "../Money";

export interface LedgerEntryRow {
  id: string;
  date: string;
  voucherNo: string;
  particulars: string;
  debitMinor: string;
  creditMinor: string;
  balanceMinor: string;
  balanceSide: 'dr' | 'cr';
}

export interface LedgerTableProps {
  accountName: string;
  openingMinor: string;
  openingSide: 'dr' | 'cr';
  closingMinor: string;
  closingSide: 'dr' | 'cr';
  rows: LedgerEntryRow[];
  currency?: string;
  onDrillDown?: (row: LedgerEntryRow) => void;
}

export const LedgerTable: React.FC<LedgerTableProps> = ({
  accountName,
  openingMinor,
  openingSide,
  closingMinor,
  closingSide,
  rows,
  currency = 'INR',
  onDrillDown,
}) => {

  return (
    <Card title={accountName}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-[var(--border)] text-xs uppercase opacity-70">
              <th className="py-2 px-2 text-start">{'Date'}</th>
              <th className="py-2 px-2 text-start">{'Voucher'}</th>
              <th className="py-2 px-2 text-start">{'Particulars'}</th>
              <th className="py-2 px-2 text-end">{'Debit'}</th>
              <th className="py-2 px-2 text-end">{'Credit'}</th>
              <th className="py-2 px-2 text-end">{'Balance'}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-[var(--border)] font-medium bg-slate-500/5">
              <td colSpan={5} className="py-2 px-2">
                {'Opening Balance'}
              </td>
              <td className="py-2 px-2 text-end">
                <MoneyDisplay minorUnits={openingMinor} currency={currency} side={openingSide} />
              </td>
            </tr>
            {rows.map((row) => (
              <tr
                key={row.id}
                tabIndex={onDrillDown ? 0 : undefined}
                onClick={() => onDrillDown?.(row)}
                onKeyDown={(e) => {
                  if (onDrillDown && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onDrillDown(row);
                  }
                }}
                className={`border-b border-[var(--border)] ${onDrillDown ? 'cursor-pointer hover:bg-slate-500/5 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]' : ''}`}
              >
                <td className="py-2 px-2">{row.date}</td>
                <td className="py-2 px-2 font-mono text-xs">{row.voucherNo}</td>
                <td className="py-2 px-2">{row.particulars}</td>
                <td className="py-2 px-2 text-end">
                  {row.debitMinor !== '0' ? <MoneyDisplay minorUnits={row.debitMinor} currency={currency} /> : '—'}
                </td>
                <td className="py-2 px-2 text-end">
                  {row.creditMinor !== '0' ? <MoneyDisplay minorUnits={row.creditMinor} currency={currency} /> : '—'}
                </td>
                <td className="py-2 px-2 text-end">
                  <MoneyDisplay minorUnits={row.balanceMinor} currency={currency} side={row.balanceSide} />
                </td>
              </tr>
            ))}
            <tr className="font-semibold bg-slate-500/5">
              <td colSpan={5} className="py-2 px-2">
                {'Closing Balance'}
              </td>
              <td className="py-2 px-2 text-end">
                <MoneyDisplay minorUnits={closingMinor} currency={currency} side={closingSide} />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
};
