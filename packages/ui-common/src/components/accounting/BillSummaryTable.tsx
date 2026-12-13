import React from 'react';
import { Button } from '../Button';
import { Card } from '../FeedbackContainers';
import { MoneyDisplay } from '../Money';
import { StatusPill, type StatusTone } from '../StatusIndicators';

export interface BillSummaryRow {
  id: string;
  billNumber: string;
  partyName: string;
  billDate: string;
  dueDate: string;
  totalMinor: string;
  outstandingMinor: string;
  status: 'open' | 'partial' | 'settled' | 'overdue';
}

export interface BillSummaryTableProps {
  title?: string;
  bills: BillSummaryRow[];
  currency?: string;
  onAllocate?: (bill: BillSummaryRow) => void;
  onAutoAllocate?: () => void;
}

const STATUS_TONE: Record<BillSummaryRow['status'], StatusTone> = {
  open: 'info',
  partial: 'warning',
  settled: 'success',
  overdue: 'danger',
};

export const BillSummaryTable: React.FC<BillSummaryTableProps> = ({
  title = 'Pending Bills',
  bills,
  currency = 'INR',
  onAllocate,
  onAutoAllocate,
}) => (
  <Card
    title={title}
    actions={
      onAutoAllocate ? (
        <Button size="sm" variant="outline" onClick={onAutoAllocate}>
          Auto-allocate
        </Button>
      ) : undefined
    }
  >
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="border-b border-[var(--border)] text-xs text-[var(--text-muted)]">
            <th className="text-start py-2 font-semibold">Bill #</th>
            <th className="text-start py-2 font-semibold">Party</th>
            <th className="text-start py-2 font-semibold">Due Date</th>
            <th className="text-end py-2 font-semibold">Total</th>
            <th className="text-end py-2 font-semibold">Outstanding</th>
            <th className="text-start py-2 font-semibold ps-3">Status</th>
            {onAllocate && <th className="text-end py-2 font-semibold">Action</th>}
          </tr>
        </thead>
        <tbody>
          {bills.map((bill) => (
            <tr key={bill.id} className="border-b border-[var(--border)] last:border-b-0">
              <td className="py-2 font-medium">{bill.billNumber}</td>
              <td className="py-2">{bill.partyName}</td>
              <td className="py-2 text-[var(--text-muted)]">{bill.dueDate}</td>
              <td className="py-2 text-end"><MoneyDisplay minorUnits={bill.totalMinor} currency={currency} /></td>
              <td className="py-2 text-end font-semibold"><MoneyDisplay minorUnits={bill.outstandingMinor} currency={currency} /></td>
              <td className="py-2 ps-3"><StatusPill label={bill.status} tone={STATUS_TONE[bill.status]} /></td>
              {onAllocate && (
                <td className="py-2 text-end">
                  <Button size="sm" variant="ghost" disabled={bill.status === 'settled'} onClick={() => onAllocate(bill)}>
                    Allocate
                  </Button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </Card>
);
